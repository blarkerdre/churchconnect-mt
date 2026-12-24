import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search } from "lucide-react";

// The same search, date range and status row for cases and life events.
export default function PastoralRecordFilters({
  search, onSearch, searchPlaceholder, actions,
  showAdvanced, from, to, onFrom, onTo,
  stateLabel, state, stateOptions, onState, exports,
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={search} onChange={e => onSearch(e.target.value)} className="pl-10" />
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {showAdvanced && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-auto">
            <Label className="text-xs text-muted-foreground">From</Label>
            <Input aria-label="From date" type="date" value={from} onChange={e => onFrom(e.target.value)} className="w-full sm:w-40" />
          </div>
          <div className="w-full sm:w-auto">
            <Label className="text-xs text-muted-foreground">To</Label>
            <Input aria-label="To date" type="date" value={to} onChange={e => onTo(e.target.value)} className="w-full sm:w-40" />
          </div>
          <div className="w-full sm:w-auto">
            <Label className="text-xs text-muted-foreground">{stateLabel}</Label>
            <Select value={state} onValueChange={onState}>
              <SelectTrigger aria-label={stateLabel} className="w-full sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                {stateOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {exports}
        </div>
      )}
    </div>
  );
}
