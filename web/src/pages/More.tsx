import { Link } from 'react-router-dom';
import { useApp } from '../lib/store';
import { navItems } from '../components/nav';
import { PageHeader } from '../components/ui';

export default function More() {
  const { s, logout } = useApp();
  const { more } = navItems(s);
  return (
    <>
      <PageHeader title="More" />
      <div className="grid grid-cols-2 gap-3">
        {more.map((n) => (
          <Link key={n.to} to={n.to} className="glass flex flex-col items-center gap-2 p-5">
            <span className="text-3xl">{n.emoji}</span>
            <span>{n.label}</span>
          </Link>
        ))}
      </div>
      <button className="btn btn-ghost mt-6 w-full" onClick={logout}>Sign out</button>
    </>
  );
}
