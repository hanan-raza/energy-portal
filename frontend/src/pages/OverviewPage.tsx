const services = [
  {
    name: 'meter-data-service',
    description: '15-minute consumption values per market location, with gap filling and anomaly detection.',
  },
  {
    name: 'edifact-energy-parser',
    description: 'Incoming MSCONS and UTILMD market messages, validated and explained.',
  },
  {
    name: 'energy-billing-engine',
    description: 'Invoices with a calculation tree for every amount, and fixed vs. dynamic tariff comparison.',
  },
]

export default function OverviewPage() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          One view of customers, consumption, invoices and market communication. The portal reads from three backend
          services through its own backend-for-frontend.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {services.map((service) => (
          <li key={service.name} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-mono text-sm font-semibold text-teal-800">{service.name}</h2>
            <p className="mt-2 text-sm text-slate-600">{service.description}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
