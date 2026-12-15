#![cfg_attr(target_os = "solana", no_std)]

const RECIPE: [u8; 32] = [0x30, 0xd2, 0x7a, 0xa9, 0x9d, 0xb0, 0x59, 0xfa, 0xcb, 0x40, 0xe7, 0xf9, 0x1e, 0x01, 0xb2, 0xec, 0x7d, 0xb3, 0xb1, 0xa9, 0x73, 0x02, 0xc0, 0x80, 0xa8, 0xb3, 0x38, 0x0c, 0xf1, 0xa4, 0x28, 0xde];
const REVEAL: [u8; 32] = [0x2f, 0x3c, 0xe1, 0x99, 0xb5, 0xc8, 0xe2, 0xf9, 0x97, 0xcd, 0x77, 0xd8, 0xa2, 0x87, 0x74, 0xd7, 0xc0, 0x5f, 0xca, 0xad, 0xaa, 0x9e, 0xbb, 0x1c, 0xe7, 0x65, 0x3c, 0xcd, 0x68, 0xcc, 0x0f, 0xad];
const GGUF: [u8; 32] = [0x99, 0xf7, 0x11, 0x58, 0xac, 0xc1, 0x0a, 0xa5, 0xad, 0xa8, 0xb6, 0xfd, 0x66, 0x77, 0x3a, 0x93, 0x70, 0x3c, 0x90, 0x1d, 0x9f, 0xdd, 0xa9, 0x24, 0x36, 0xec, 0x9e, 0x20, 0xc3, 0xbd, 0xa7, 0xba];
pub const MODEL_SEED: &[u8] = b"model-v1";
pub const ACCOUNT_BYTES: usize = 128;

pub fn encode_genesis(bump: u8) -> [u8; ACCOUNT_BYTES] {
    let mut out = [0; ACCOUNT_BYTES];
    out[..8].copy_from_slice(b"BMRMODL1");
    out[8..11].copy_from_slice(&[1, bump, 1]);
    out[12..16].copy_from_slice(&408u32.to_le_bytes());
    out[16..48].copy_from_slice(&REVEAL);
    out[52..84].copy_from_slice(&RECIPE);
    out[84..116].copy_from_slice(&GGUF);
    out[116..124].copy_from_slice(&4_223_361_792u64.to_le_bytes());
    out
}

// Candidate only. Host tests below check the serializer. The CPI and SBF
// paths require a pinned SBF build and exact ELF LiteSVM tests before use.
#[cfg(target_os = "solana")]
mod sbf {
    use super::*;
    use pinocchio::{
        cpi::{Seed, Signer}, error::ProgramError, AccountView, Address, ProgramResult,
    };

    pinocchio::program_entrypoint!(process);
    pinocchio::no_allocator!();
    pinocchio::nostd_panic_handler!();

    fn process(program: &Address, accounts: &mut [AccountView], ix: &[u8]) -> ProgramResult {
        if ix != [0] {
            return Err(ProgramError::InvalidInstructionData);
        }
        let [payer, target, system] = accounts else {
            return Err(ProgramError::NotEnoughAccountKeys);
        };
        if system.address() != &pinocchio_system::ID || !system.executable() {
            return Err(ProgramError::IncorrectProgramId);
        }
        if !payer.is_signer() {
            return Err(ProgramError::MissingRequiredSignature);
        }
        if !payer.is_writable() || !target.is_writable() ||
            payer.address() == target.address() || !payer.owned_by(&pinocchio_system::ID) ||
            !payer.is_data_empty() || payer.executable() || target.executable() {
            return Err(ProgramError::InvalidAccountData);
        }
        let (canonical, bump) = Address::try_find_program_address(&[MODEL_SEED, &RECIPE], program)
            .ok_or(ProgramError::InvalidSeeds)?;
        if target.address() != &canonical {
            return Err(ProgramError::InvalidSeeds);
        }
        if target.owned_by(program) {
            return Err(ProgramError::AccountAlreadyInitialized);
        }
        if !target.owned_by(&pinocchio_system::ID) || !target.is_data_empty() {
            return Err(ProgramError::InvalidAccountData);
        }
        let bump_seed = [bump];
        let seeds = [Seed::from(MODEL_SEED), Seed::from(RECIPE.as_slice()), Seed::from(bump_seed.as_slice())];
        pinocchio_system::create_account_with_minimum_balance_signed(
            target, ACCOUNT_BYTES, program, payer, None, &[Signer::from(&seeds)],
        )?;
        let mut bytes = target.try_borrow_mut()?;
        if bytes.len() != ACCOUNT_BYTES {
            return Err(ProgramError::InvalidAccountData);
        }
        bytes.copy_from_slice(&encode_genesis(bump));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_and_reserved_fields() {
        let a = encode_genesis(254);
        assert_eq!(&a[..12], b"BMRMODL1\x01\xfe\x01\x00");
        assert_eq!(&a[12..16], &408u32.to_le_bytes());
        assert_eq!(&a[16..48], &REVEAL);
        assert_eq!(&a[48..52], &[0; 4]);
        assert_eq!(&a[52..84], &RECIPE);
        assert_eq!(&a[84..116], &GGUF);
        assert_eq!(&a[116..124], &4_223_361_792u64.to_le_bytes());
        assert_eq!(&a[124..128], &[0; 4]);
    }

    #[test]
    fn changing_bump_changes_only_its_byte() {
        let a = encode_genesis(254);
        let b = encode_genesis(255);
        assert_eq!((0..ACCOUNT_BYTES).filter(|&i| a[i] != b[i]).collect::<Vec<_>>(), vec![9]);
    }
}
