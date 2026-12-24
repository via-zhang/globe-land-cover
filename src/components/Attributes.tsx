import { formatValue, label } from '../lib/format'
import type { Observation } from '../lib/types'
import { Section } from './ui'

const CONDITIONS = [
  'DryGround',
  'Muddy',
  'StandingWater',
  'SnowIce',
  'RainingSnowing',
  'LeavesOnTrees',
]
const RECORD = ['CountryName', 'Elevation', 'DataSource']

function Fields({ columns, observation }: { columns: string[]; observation: Observation }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {columns.map((column) => (
        <div key={column} className="min-w-0">
          <dt className="text-sm text-ink-soft">{label(column)}</dt>
          <dd className="break-words">{formatValue(column, observation[column])}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function Attributes({ observation }: { observation: Observation }) {
  const has = (column: string) => observation[column] !== undefined
  const conditions = CONDITIONS.filter(has)

  return (
    <>
      {observation.FieldNotes !== undefined && (
        <Section title="Field notes">
          <p className="leading-relaxed break-words whitespace-pre-wrap">
            {String(observation.FieldNotes)}
          </p>
        </Section>
      )}
      {conditions.length > 0 && (
        <Section title="Conditions on the day">
          <Fields columns={conditions} observation={observation} />
        </Section>
      )}
      <Section title="Record">
        <Fields columns={RECORD.filter(has)} observation={observation} />
        <p className="mt-4 text-sm text-ink-soft">
          Many observations are made at home, so positions here are rounded to about 1 km.
        </p>
      </Section>
    </>
  )
}
