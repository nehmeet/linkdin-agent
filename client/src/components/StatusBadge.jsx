const STATUS_STYLES = {
  generating:          'bg-blue-100 text-blue-800',
  awaiting_feedback:   'bg-orange-100 text-orange-800',
  awaiting_approval:   'bg-violet-100 text-violet-800',
  scheduled:           'bg-green-100 text-green-800',
  posted:              'bg-emerald-100 text-emerald-800',
  error:               'bg-red-100 text-red-800',
};

export default function StatusBadge({ status }) {
  if (!status) return null;
  const label = status.replace(/_/g, ' ');
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_STYLES[status] || 'bg-gray-100 text-gray-700'}`}>
      {label}
    </span>
  );
}
