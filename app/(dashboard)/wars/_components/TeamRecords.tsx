import { DataTable } from '@tacticus/ui-kit'
export function TeamRecords({
  rows
}: {
  rows: { name: string; a: string; b: string }[]
}) {
  return (
    <DataTable
      aria-label="Team records"
      rows={rows}
      rowKey={(row) => row.name}
      density="compact"
      tableClassName="table-fixed text-sm [&_td]:px-1! [&_th]:px-1! [&_td]:wrap-anywhere [&_th]:whitespace-normal!"
      columns={[
        {
          key: 'name',
          header: 'Record',
          render: (row) => row.name,
          sortable: false,
          rowHeader: true
        },
        {
          key: 'a',
          header: 'Pinned',
          render: (row) => (
            <span className="font-semibold tabular-nums">{row.a}</span>
          ),
          sortable: false,
          align: 'right'
        },
        {
          key: 'b',
          header: 'Selected',
          render: (row) => (
            <span className="font-semibold tabular-nums">{row.b}</span>
          ),
          sortable: false,
          align: 'right'
        }
      ]}
    />
  )
}
