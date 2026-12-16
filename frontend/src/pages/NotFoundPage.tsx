import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-slate-600">This page does not exist.</p>
      <Link to="/" className="font-medium text-teal-700 hover:underline">
        Back to the overview
      </Link>
    </section>
  )
}
