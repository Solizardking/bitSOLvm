namespace BitSOLvm

/-- An abstract model key; no cryptographic properties are assumed. -/
abbrev Key := Nat
structure Record where
  recipeDigest : Key
  bitcoinWitnessDigest : Nat
  modelDigest : Nat
  weightBytes : Nat
  deriving DecidableEq

abbrev Registry := Key → Option Record

/-- A rehearsal can insert the reviewed record at its own key only once.
    This model does not authenticate Bitcoin or specify Solana account bytes. -/
def registerGenesis (reviewed : Record) (s : Registry) (key : Key) : Option Registry :=
  if key = reviewed.recipeDigest ∧ s key = none then
    some (fun k => if k = key then some reviewed else s k)
  else none

theorem first_write_binds_exact_record (r : Record) (s : Registry)
    (empty : s r.recipeDigest = none) :
    ∃ next, registerGenesis r s r.recipeDigest = some next ∧
      next r.recipeDigest = some r := by
  refine ⟨fun k => if k = r.recipeDigest then some r else s k, ?_, ?_⟩
  · simp [registerGenesis, empty]
  · simp

theorem duplicate_rejected (r : Record) (s : Registry) (prior : Record)
    (occupied : s r.recipeDigest = some prior) :
    registerGenesis r s r.recipeDigest = none := by
  simp [registerGenesis, occupied]

theorem wrong_key_rejected (r : Record) (s : Registry) (key : Key)
    (wrong : key ≠ r.recipeDigest) :
    registerGenesis r s key = none := by
  simp [registerGenesis, wrong]

theorem unrelated_key_unchanged (r : Record) (s next : Registry) (key k : Key)
    (other : k ≠ key) (accepted : registerGenesis r s key = some next) :
    next k = s k := by
  unfold registerGenesis at accepted
  split at accepted
  · cases accepted
    simp [other]
  · contradiction

end BitSOLvm

#print axioms BitSOLvm.first_write_binds_exact_record
#print axioms BitSOLvm.duplicate_rejected
#print axioms BitSOLvm.wrong_key_rejected
#print axioms BitSOLvm.unrelated_key_unchanged
