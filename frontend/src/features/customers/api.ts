import { useQuery } from '@tanstack/react-query'
import { getJson } from '../../lib/api.ts'

/** A row of the customer table, from GET /bff/customers. */
export interface CustomerRow {
  id: string
  customerNumber: string
  name: string
  /** Supplied market locations (MaLo-IDs). */
  marketLocationIds: string[]
  /** Contracts that supply today. */
  activeContracts: number
  contracts: number
}

/** A supply contract (Liefervertrag), from GET /bff/customers/{id}/contracts. */
export interface ContractRow {
  contractNumber: string
  marketLocationId: string
  /** First day of supply (Lieferbeginn), yyyy-MM-dd. */
  startDate: string
  /** Last day of supply (Lieferende); null while open-ended. */
  endDate: string | null
  active: boolean
  /** The tariff in effect today. */
  tariff: string
  tariffType: 'Fixed' | 'Dynamic'
}

export interface CustomerContracts {
  customer: { id: string; customerNumber: string; name: string }
  contracts: ContractRow[]
}

export const customerKeys = {
  all: ['customers'] as const,
  contracts: (id: string) => ['customers', id, 'contracts'] as const,
}

export function useCustomers() {
  return useQuery({
    queryKey: customerKeys.all,
    queryFn: ({ signal }) => getJson<CustomerRow[]>('/bff/customers', signal),
  })
}

export function useCustomerContracts(id: string) {
  return useQuery({
    queryKey: customerKeys.contracts(id),
    queryFn: ({ signal }) => getJson<CustomerContracts>(`/bff/customers/${encodeURIComponent(id)}/contracts`, signal),
  })
}
