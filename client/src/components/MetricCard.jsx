export default function MetricCard({ label, value, sublabel, color = 'blue' }) {
  const colors = {
    blue:   'border-blue-200 bg-blue-50',
    green:  'border-green-200 bg-green-50',
    violet: 'border-violet-200 bg-violet-50',
    gray:   'border-gray-200 bg-gray-50',
  };
  return (
    <div className={`border-2 rounded-xl p-5 ${colors[color]}`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
      {sublabel && <p className="text-xs text-gray-500 mt-0.5">{sublabel}</p>}
    </div>
  );
}
