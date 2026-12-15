use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_account::Account;
use solana_address::{address, Address};
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;

const PROGRAM: Address = Address::new_from_array([42; 32]); // local VM only
const SYSTEM: Address = address!("11111111111111111111111111111111");
const RECIPE: &str = "30d27aa99db059facb40e7f91e01b2ec7db3b1a97302c080a8b3380cf1a428de";
const REVEAL: &str = "2f3ce199b5c8e2f997cd77d8a28774d7c05fcaadaa9ebb1ce7653ccd68cc0fad";
const GGUF: &str = "99f71158acc10aa5ada8b6fd66773a93703c901d9fdda92436ec9e20c3bda7ba";

fn hex(s: &str) -> Vec<u8> {
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i+2],16).unwrap()).collect()
}
fn model() -> (Address,u8) {
    Address::find_program_address(&[b"model-v1",&hex(RECIPE)],&PROGRAM)
}
fn expected(bump:u8) -> Vec<u8> {
    [b"BMRMODL1".to_vec(),vec![1,bump,1,0],408u32.to_le_bytes().to_vec(),hex(REVEAL),
     vec![0;4],hex(RECIPE),hex(GGUF),4_223_361_792u64.to_le_bytes().to_vec(),vec![0;4]].concat()
}
fn init() -> (LiteSVM,Keypair) {
    let elf=std::fs::read(std::env::var("BMR_ELF").expect("explicit ELF path required")).unwrap();
    assert!(elf.starts_with(b"\x7fELF"),"not an ELF");
    assert_eq!(format!("{:x}",Sha256::digest(&elf)),
        std::env::var("BMR_ELF_SHA256").expect("explicit ELF digest required"));
    let mut vm=LiteSVM::new();
    vm.add_program(PROGRAM,&elf).expect("VM must load the exact ELF");
    let payer=Keypair::new();
    vm.airdrop(&payer.pubkey(),1_000_000_000).unwrap();
    (vm,payer)
}
fn ix(payer:Address,target:Address) -> Instruction {
    Instruction{program_id:PROGRAM,accounts:vec![AccountMeta::new(payer,true),
      AccountMeta::new(target,false),AccountMeta::new_readonly(SYSTEM,false)],data:vec![0]}
}
fn tx(vm:&LiteSVM,payer:&Keypair,i:Instruction)->Transaction {
    let hash=vm.latest_blockhash();
    let msg=Message::new_with_blockhash(&[i],Some(&payer.pubkey()),&hash);
    Transaction::new(&[payer],msg,hash)
}
#[test]
fn registration_and_duplicate_preserve_exact_bytes() {
    let (mut vm,payer)=init();
    let (pda,bump)=model();
    let t=tx(&vm,&payer,ix(payer.pubkey(),pda));
    let ok=vm.send_transaction(t).unwrap();
    println!("registration CU: {}",ok.compute_units_consumed);
    let a=vm.get_account(&pda).unwrap();
    assert_eq!(a.owner,PROGRAM);
    assert_eq!(a.data,expected(bump));
    vm.expire_blockhash();
    let t=tx(&vm,&payer,ix(payer.pubkey(),pda));
    let err=vm.send_transaction(t).unwrap_err();
    assert!(format!("{:?}",err.err).contains("AccountAlreadyInitialized"),"{err:?}");
    assert_eq!(vm.get_account(&pda).unwrap(),a);
}
#[test]
fn prefunded_canonical_pda_initializes() {
    let (mut vm,payer)=init();
    let (pda,bump)=model();
    vm.set_account(pda,Account{lamports:1,owner:SYSTEM,..Account::default()}).unwrap();
    let t=tx(&vm,&payer,ix(payer.pubkey(),pda));
    vm.send_transaction(t).unwrap();
    let a=vm.get_account(&pda).unwrap();
    assert_eq!(a.owner,PROGRAM);
    assert_eq!(a.data,expected(bump));
}
#[test]
fn rejected_transitions_leave_registry_unchanged() {
    let (pda,_)=model();
    for case in 0..6 {
        let (mut vm,payer)=init();
        let mut i=ix(payer.pubkey(),pda);
        let other=Keypair::new().pubkey();
        let expected=match case {
            0=>{i.data.push(99);"InvalidInstructionData"},
            1=>{i.accounts[1]=AccountMeta::new(other,false);"InvalidSeeds"},
            2=>{i.accounts[1]=AccountMeta::new_readonly(pda,false);"InvalidAccountData"},
            3=>{i.accounts[0]=AccountMeta::new(other,false);
                vm.set_account(other,Account{lamports:1,owner:SYSTEM,..Account::default()}).unwrap();
                "MissingRequiredSignature"},
            4=>{i.accounts[2]=AccountMeta::new_readonly(other,false);
                vm.set_account(other,Account{lamports:1,owner:SYSTEM,..Account::default()}).unwrap();
                "IncorrectProgramId"},
            _=>{vm.set_account(pda,Account{lamports:1_000_000,owner:other,..Account::default()}).unwrap();
                "InvalidAccountData"}
        };
        let before=vm.get_account(&pda);
        let t=tx(&vm,&payer,i);
        let err=vm.send_transaction(t).unwrap_err();
        assert!(format!("{:?}",err.err).contains(expected),"case {case}: {err:?}");
        assert_eq!(vm.get_account(&pda),before);
    }
}
