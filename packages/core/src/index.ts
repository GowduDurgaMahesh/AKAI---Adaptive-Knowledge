export function zeroOnly(mode:unknown) {
  return mode === 'zero-only'
}
// Future dispatchers must call this before any external job.
export function eligible(mode:unknown, proof?:{free:boolean,hardStop:boolean,privacy:boolean,capacity:number}) {
  return zeroOnly(mode) && proof?.free===true && proof.hardStop===true &&
    proof.privacy===true && Number.isFinite(proof.capacity) && proof.capacity>0
}
