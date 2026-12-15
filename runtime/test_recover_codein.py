import importlib.util
from pathlib import Path
import struct
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("recovery",Path(__file__).with_name("recover-codein.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

def b58(b):
    n=int.from_bytes(b,"big")
    s=""
    while n:
        n,r=divmod(n,58)
        s=m.B58[r]+s
    return "1"*(len(b)-len(b.lstrip(b"\0")))+s

def bs(s):
    b=s.encode()
    return struct.pack("<I",len(b))+b
ROOT=b58(b'r'*64)
SESSION=b58(b's'*32)
WRITER=b58(b'w'*32)
S1=b58(b'1'*64)
S2=b58(b'2'*64)
def tx(sig,slot,blob,accounts):
    return {"slot":slot,"meta":{"err":None},"transaction":{"signatures":[sig],"message":{
        "accountKeys":[WRITER,SESSION,m.PROGRAM],"header":{"numRequiredSignatures":1},
        "instructions":[{"data":b58(blob),"accounts":accounts,"programIdIndex":2}]}}}
def root():
    return tx(ROOT,3,m.FINAL+bs(SESSION)+bs('{"total_chunks":2,"method":0}')+
              b'\1'+struct.pack('<QI',7,2),[0,1])
def chunk(sig,idx,data):
    return tx(sig,1,m.CHUNK+struct.pack('<I',idx)+bs(data)+b'\0\0',[0,1])
def fixtures(idx2=1, missing=False):
    return [[root()], [[{"signature":s,"err":None,"slot":1} for s in [S2,S1]]],
            [None if missing else chunk(S2,idx2,'bG8='),chunk(S1,0,'aGVs')]]

class Recover(unittest.TestCase):
    def run_case(self, items, digest=None):
        with patch.object(m,"rpc",side_effect=items):
            return m.reconstruct("https://api.mainnet-beta.solana.com",ROOT,digest or m.hashlib.sha256(b'hello').hexdigest())
    def test_out_of_order(self):
        self.assertEqual(self.run_case(fixtures())[0],b'hello')
    def test_data_url(self):
        self.assertEqual(m.decode_payload("data:application/octet-stream;name=test;base64,aGVsbG8="), b"hello")
        with self.assertRaises(ValueError):
            m.decode_payload("data:text/plain,hello")
    def test_duplicate(self):
        with self.assertRaisesRegex(ValueError,"duplicate chunk"):
            self.run_case(fixtures(0))
    def test_missing(self):
        with self.assertRaisesRegex(ValueError,"missing transaction"):
            self.run_case(fixtures(missing=True))
    def test_digest(self):
        with self.assertRaisesRegex(ValueError,"SHA256 mismatch"):
            self.run_case(fixtures(),"0"*64)
    def test_wrong_program(self):
        v=fixtures()
        v[2][0]["transaction"]["message"]["accountKeys"][-1]=SESSION
        with self.assertRaisesRegex(ValueError,"missing chunks"):
            self.run_case(v)

if __name__=="__main__":
    unittest.main()
