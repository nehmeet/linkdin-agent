import { useState } from 'react';
import { Edit2, Check } from 'lucide-react';

export default function DraftCard({ draft, index, onSelect, isSelected }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(draft);

  const handleSelect = () => {
    onSelect(index, editText !== draft ? editText : null);
  };

  return (
    <div className={`flex flex-col h-full border-2 rounded-xl p-5 transition-all ${isSelected ? 'border-linkedin bg-linkedin/5' : 'border-gray-200 hover:border-linkedin/50'}`}>
      <div className="flex justify-between items-center mb-3">
        <span className="text-sm font-semibold text-gray-700">Variant {index + 1}</span>
        <div className="flex items-center gap-2">
          {isSelected && <span className="text-xs bg-linkedin text-white px-2 py-0.5 rounded-full">Selected</span>}
          {!isSelected && !isEditing && (
            <button 
              onClick={() => setIsEditing(true)} 
              className="p-1 text-gray-400 hover:text-linkedin transition-colors"
              title="Edit draft manually"
            >
              <Edit2 size={16} />
            </button>
          )}
          {!isSelected && isEditing && (
            <button 
              onClick={() => setIsEditing(false)} 
              className="p-1 text-emerald-600 hover:bg-emerald-50 rounded transition-colors"
              title="Done editing"
            >
              <Check size={16} />
            </button>
          )}
        </div>
      </div>
      
      <div className="flex-1 flex flex-col min-h-[300px]">
        {isEditing ? (
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="flex-1 w-full text-sm text-gray-800 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50 focus:border-transparent resize-y min-h-[300px]"
          />
        ) : (
          <p className="flex-1 text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{editText}</p>
        )}
      </div>

      <button
        onClick={handleSelect}
        className="mt-auto w-full py-2 text-sm font-medium rounded-lg border-2 border-linkedin text-linkedin hover:bg-linkedin hover:text-white transition-colors"
      >
        {isSelected ? 'Selected' : `Select Variant ${index + 1}`}
      </button>
    </div>
  );
}
