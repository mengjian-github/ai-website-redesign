import { CopyText } from "./CopyText";

type TableCopy = {
  columns: string[];
  rows: Array<{ cells: string[] }>;
  lastCheckedAt?: string;
};

export default function ComparisonTable({ table }: { table: TableCopy }) {
  return <div className="comparison-wrap">
    {table.lastCheckedAt ? <p className="checked-at">Last checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time></p> : null}
    {/* The table keeps its own horizontal scroll box on narrow screens (inline-style width, the site's own CSS). */}
    <div className="ss-scroll" style={{ overflowX: "auto", maxWidth: "100%" }} tabIndex={0} role="region" aria-label="Plan comparison">
      <table className="comparison-table">
        <thead><tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{table.rows.map((row, index) => <tr key={`${row.cells[0]}-${index}`}>{row.cells.map((cell, cellIndex) => cellIndex === 0
          ? <th key={cellIndex} scope="row"><CopyText text={cell} /></th>
          : <td key={cellIndex}><CopyText text={cell} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}
