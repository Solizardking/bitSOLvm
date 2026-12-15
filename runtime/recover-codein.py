#!/usr/bin/env python3
"""Bounded, read-only recovery of one Code-In session; no gateway fallbacks."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import struct
import time
import urllib.request

PROGRAM = "9KLLchQVJpGkw4jPuUmnvqESdR7mtNCYr3qS4iQLabs"
B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
FINAL = bytes.fromhex("51b1057ad57d15ee")
CHUNK = bytes.fromhex("d108657ba5cd6c36")
MAX_CHUNKS = 512

def decode58(s):
    if not isinstance(s, str) or len(s) > 6000:
        raise ValueError("bad base58 length")
    n = 0
    for c in s:
        n = 58 * n + B58.index(c)
    return b"\0" * (len(s) - len(s.lstrip("1"))) + n.to_bytes((n.bit_length()+7)//8,"big")

def readstr(blob, pos):
    size = struct.unpack_from("<I", blob, pos)[0]
    end = pos + 4 + size
    if end > len(blob):
        raise ValueError("truncated Borsh string")
    return blob[pos+4:end].decode("utf-8"), end

def rpc(url, requests):
    if not requests or len(requests)>4:
        raise ValueError("bad batch size")
    call = [dict(jsonrpc="2.0", id=i+1, method=m, params=p) for i,(m,p) in enumerate(requests)]
    req = urllib.request.Request(url, data=json.dumps(call if len(call)>1 else call[0]).encode(),
        headers={"Content-Type":"application/json","User-Agent":"Mozilla/5.0"})
    for i in range(4):
        try:
            with urllib.request.urlopen(req,timeout=18) as f:
                response=json.loads(f.read(2_000_000))
            out=response if isinstance(response,list) else [response]
            if any("error" in a for a in out):
                raise ValueError("RPC rejected request (code %s)" % next(a["error"].get("code", "?") for a in out if "error" in a))
            if sorted(x["id"] for x in out)!=list(range(1,len(call)+1)):
                raise ValueError("incomplete RPC response")
            return [x["result"] for x in sorted(out,key=lambda x:x["id"])]
        except (OSError, ValueError):
            if i==3: raise
            time.sleep(3 * (i+1))

def request_tx(sig):
    return ("getTransaction",[sig,dict(encoding="json",commitment="finalized",maxSupportedTransactionVersion=1)])

def instructions(t, sig):
    if t is None or t["meta"]["err"] is not None or t["transaction"]["signatures"][0]!=sig:
        raise ValueError("missing, failed or mismatched transaction")
    msg=t["transaction"]["message"]
    static=msg["accountKeys"]
    loaded=t["meta"].get("loadedAddresses",{})
    keys=static+loaded.get("writable",[])+loaded.get("readonly",[])
    signers=set(static[:msg["header"]["numRequiredSignatures"]])
    return static[0], signers, [(decode58(ix["data"]), [keys[i] for i in ix["accounts"]])
             for ix in msg["instructions"] if keys[ix["programIdIndex"]]==PROGRAM]

def decode_payload(data):
    # Code-In binary files may use a data URL; no other URI or encoding is followed.
    if data.startswith("data:"):
        head, sep, data = data.partition(",")
        if not sep or len(head) > 1024 or not head.endswith(";base64"):
            raise ValueError("unsupported data URL")
    return base64.b64decode(data, validate=True)

def reconstruct(url, root, expect):
    if len(decode58(root))!=64 or not re.fullmatch(r"[a-f0-9]{64}",expect):
        raise ValueError("root signature and trusted SHA256 required")
    final=rpc(url,[request_tx(root)])[0]
    writer,signers,ix=instructions(final,root)
    matches=[(b,a) for b,a in ix if b.startswith(FINAL)]
    if len(matches)!=1: raise ValueError("expected one Code-In finalization")
    b,a=matches[0]
    session,pos=readstr(b,8); raw,pos=readstr(b,pos); meta=json.loads(raw)
    if len(decode58(session))!=32 or session not in a or writer not in signers:
        raise ValueError("unexpected session or writer")
    if len(b[pos:])!=13 or b[pos]!=1:
        raise ValueError("expected SessionFinalize")
    count=struct.unpack_from("<I",b,pos+9)[0]
    if not 0<count<=MAX_CHUNKS or meta.get("total_chunks")!=count or meta.get("method")!=0:
        raise ValueError("unsupported encoding or chunk count")
    listed=rpc(url,[("getSignaturesForAddress",[session,dict(limit=MAX_CHUNKS+20,commitment="finalized")])])[0]
    if len(listed)>=MAX_CHUNKS+20: raise ValueError("session exceeds read budget")
    sigs=[x["signature"] for x in listed if x["err"] is None and x["slot"]<=final["slot"] and x["signature"]!=root]
    if len(set(sigs))!=len(sigs): raise ValueError("duplicate history entries")
    print(f"Finalized slot {final['slot']}, {count} chunks, {len(sigs)} history entries",flush=True)
    chunks={}
    batch_size = 4 if url == "https://api.mainnet-beta.solana.com" else 1
    for at in range(0,len(sigs),batch_size):
        part=sigs[at:at+batch_size]
        for sig,t in zip(part,rpc(url,[request_tx(s) for s in part]),strict=True):
            if t is None: raise ValueError("missing transaction history")
            _,auth,ix=instructions(t,sig)
            if writer not in auth or t["slot"]>final["slot"]: continue
            for b,keys in ix:
                if not b.startswith(CHUNK) or keys[:2]!=[writer,session]: continue
                idx=struct.unpack_from("<I",b,8)[0]
                code,end=readstr(b,12)
                if b[end:]!=b"\0\0" or idx>=count or idx in chunks:
                    raise ValueError("invalid or duplicate chunk")
                chunks[idx]=code
        if at%80==0: print(f"Recovered {len(chunks)}/{count}",flush=True)
        if at+batch_size<len(sigs): time.sleep(5 if batch_size > 1 else 1)
    if set(chunks)!=set(range(count)):raise ValueError("missing chunks")
    recovered=decode_payload("".join(chunks[i] for i in range(count)))
    got=hashlib.sha256(recovered).hexdigest()
    if got!=expect:raise ValueError("artifact SHA256 mismatch")
    return recovered, {"root":root,"slot":final["slot"],"chunks":count,"bytes":len(recovered),"sha256":got}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--rpc",choices=["https://api.mainnet-beta.solana.com","https://solana-rpc.publicnode.com"],default="https://api.mainnet-beta.solana.com")
    p.add_argument("--sig",required=True)
    p.add_argument("--sha256",required=True)
    p.add_argument("--out",type=Path,required=True)
    args=p.parse_args()
    data,record=reconstruct(args.rpc,args.sig,args.sha256)
    with args.out.open("xb") as f: f.write(data)
    print(json.dumps(record))
