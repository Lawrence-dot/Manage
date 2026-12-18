import { Link } from 'react-router-dom';
import { Button } from '../components/ui';

export function NotFound() {
  return (
    <div className="mx-auto max-w-page px-4 sm:px-6 py-24 text-center">
      <p className="font-display text-7xl text-accent/30">404</p>
      <h1 className="mt-4 font-display text-3xl text-ink">That page does not exist</h1>
      <p className="mt-2 text-muted">The link may be broken, or the page may have moved.</p>
      <Link to="/" className="inline-block mt-8">
        <Button>Back to LManage</Button>
      </Link>
    </div>
  );
}