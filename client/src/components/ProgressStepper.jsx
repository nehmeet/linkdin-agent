import { Check } from 'lucide-react';

export default function ProgressStepper({ currentStep }) {
  const steps = ['Style Memory', 'Idea Input', 'Draft Review', 'Approval', 'Scheduled'];
  const currentIndex = steps.indexOf(currentStep) !== -1 ? steps.indexOf(currentStep) : 1;

  return (
    <div className="flex items-center justify-between w-full mb-10 pt-4">
      {steps.map((step, idx) => {
        const isCompleted = idx < currentIndex;
        const isActive = idx === currentIndex;
        
        return (
          <div key={idx} className="flex flex-col items-center flex-1 relative">
            {idx !== 0 && (
              <div 
                className={`absolute left-0 top-4 -z-10 w-[calc(100%-2.5rem)] -translate-x-1/2 h-1.5 rounded-full transition-colors duration-500 ${isCompleted ? 'bg-linkedin' : 'bg-gray-100'}`} 
              />
            )}
            <div 
              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300 ${isActive ? 'bg-linkedin text-white ring-4 ring-linkedin/20 shadow-sm scale-110' : isCompleted ? 'bg-linkedin text-white' : 'bg-white text-gray-400 border-2 border-gray-200'}`}
            >
              {isCompleted ? <Check size={18} /> : idx + 1}
            </div>
            <span className={`text-xs mt-3 font-bold uppercase tracking-wider transition-colors ${isActive ? 'text-linkedin' : isCompleted ? 'text-gray-800' : 'text-gray-400'}`}>
              {step}
            </span>
          </div>
        );
      })}
    </div>
  );
}
