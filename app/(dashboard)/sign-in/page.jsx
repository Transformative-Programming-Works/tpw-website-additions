import { connection } from 'next/server';
import SignIn from './sign-in.jsx';

export default async function Page({ searchParams }) {
  await connection();
  const query = await searchParams;
  return <SignIn returnTo={query.returnTo} />;
}
