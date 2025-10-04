import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatPercent } from "@/lib/format";

interface ValidationSummaryProps {
  totalOwnership: number;
  coOwnerCount: number;
}

export default function ValidationSummary({ totalOwnership, coOwnerCount }: ValidationSummaryProps) {
  const remaining = 100 - totalOwnership;
  const averageOwnership = coOwnerCount > 0 ? totalOwnership / coOwnerCount : 0;
  const isValid = Math.abs(totalOwnership - 100) < 0.01;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <i className="fas fa-chart-pie text-primary"></i>
          <span>Ägarfördelning</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="flex justify-between text-sm text-muted-foreground mb-1">
            <span>Total ägarandel</span>
            <span data-testid="text-total-ownership">{formatPercent(totalOwnership, 1)}</span>
          </div>
          <Progress 
            value={totalOwnership} 
            className="h-2" 
            data-testid="progress-ownership"
          />
        </div>
        
        <div className="space-y-3">
          {isValid ? (
            <div className="flex items-center space-x-2 text-green-600">
              <i className="fas fa-check-circle"></i>
              <span className="text-sm font-medium" data-testid="text-validation-complete">
                Ägarfördelningen är komplett (100%)
              </span>
            </div>
          ) : (
            <div className="flex items-center space-x-2 text-amber-600">
              <i className="fas fa-exclamation-triangle"></i>
              <span className="text-sm font-medium" data-testid="text-validation-remaining">
                {remaining > 0 
                  ? `${formatPercent(remaining, 1)} kvarstår att fördela`
                  : `${formatPercent(Math.abs(remaining), 1)} över 100%`
                }
              </span>
            </div>
          )}
          
          <div className="text-xs text-muted-foreground">
            <i className="fas fa-info-circle mr-1"></i>
            Summan av alla ägarandelar måste vara exakt 100%
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-border">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-foreground" data-testid="text-co-owner-count">
                {coOwnerCount}
              </div>
              <div className="text-xs text-muted-foreground">Delägare</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground" data-testid="text-average-ownership">
                {formatPercent(averageOwnership, 1)}
              </div>
              <div className="text-xs text-muted-foreground">Snitt andel</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
