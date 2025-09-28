interface ProgressStep {
  number: number;
  label: string;
  isActive?: boolean;
  isCompleted?: boolean;
}

interface ProgressIndicatorProps {
  steps: ProgressStep[];
}

export default function ProgressIndicator({ steps }: ProgressIndicatorProps) {
  return (
    <div className="mb-8">
      <div className="flex items-center space-x-4">
        {steps.map((step, index) => (
          <div key={step.number} className="flex items-center">
            <div className="flex items-center space-x-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step.isActive
                    ? "bg-primary text-primary-foreground"
                    : step.isCompleted
                    ? "bg-accent text-accent-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
                data-testid={`step-${step.number}`}
              >
                {step.number}
              </div>
              <span
                className={`text-sm ${
                  step.isActive ? "font-medium text-foreground" : "text-muted-foreground"
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < steps.length - 1 && (
              <div className="w-8 border-t border-border mx-4"></div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
