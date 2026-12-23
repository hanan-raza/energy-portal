/** A customer login that Keycloak has not linked to a billing customer yet (no customer_id attribute). */
export default function NoAccountPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">No customer account linked</h1>
      <p className="max-w-2xl text-slate-600">
        You are signed in, but your login is not linked to a customer account yet, so there are no contracts or invoices
        to show. Please contact customer service.
      </p>
    </section>
  )
}
