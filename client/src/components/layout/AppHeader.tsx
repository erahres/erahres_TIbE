import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Project {
  id: string;
  name: string;
  taxYear: number;
}

export default function AppHeader() {
  const [selectedYear, setSelectedYear] = useState("2024");
  
  const { data: project } = useQuery<Project>({
    queryKey: ['/api/project'],
  });

  const years = ["2024", "2023", "2022"];

  return (
    <header className="bg-card border-b border-border shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <i className="fas fa-tree text-2xl text-primary"></i>
              <h1 className="text-xl font-semibold text-foreground">
                Skogsfastighet Deklaration
              </h1>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <label htmlFor="tax-year" className="text-sm font-medium text-muted-foreground">
                Beskattningsår:
              </label>
              <Select value={selectedYear} onValueChange={setSelectedYear} data-testid="select-tax-year">
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map(year => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <button 
              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-settings"
            >
              <i className="fas fa-cog"></i>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
