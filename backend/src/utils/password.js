import bcrypt from 'bcrypt';

const ROUNDS = 12;
export const hashPassword = (plain) => bcrypt.hash(plain, ROUNDS);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// Compare against a real hash when the email does not exist, so response time
// does not reveal whether an account exists.
let dummyHashPromise;
export const dummyVerify = async (plain) => {
  dummyHashPromise ??= bcrypt.hash('college-bazaar-dummy-password', ROUNDS);
  await bcrypt.compare(plain, await dummyHashPromise);
  return false;
};
