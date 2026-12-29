import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { formatPlanPrice } from "@/lib/personal-notes";

// Platform owner sets the price and free trial for Personal Sermon Notes
// (people who are not members of any church).
export default function PersonalNotesPlanCard() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const { data: plan, isLoading, isError } = useQuery({
    queryKey: ["personal-notes-plan"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_notes_plan")
        .select("is_enabled, amount_minor, currency, billing_interval, trial_days")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (plan) setForm({
      is_enabled: plan.is_enabled,
      price: (plan.amount_minor / 100).toFixed(2),
      currency: plan.currency,
      billing_interval: plan.billing_interval,
      trial_days: String(plan.trial_days),
    });
  }, [plan]);

  const update = (key, value) => setForm((p) => ({ ...p, [key]: value }));

  const save = async () => {
    const amount = Math.round(Number(form.price) * 100);
    const trial = Number(form.trial_days);
    if (!Number.isFinite(amount) || amount < 100 || amount > 100000) return toast.error("Enter a price between 1.00 and 1,000.00.");
    if (!Number.isInteger(trial) || trial < 0 || trial > 60) return toast.error("The free trial must be between 0 and 60 days.");
    setSaving(true);
    const { data, error } = await supabase
      .from("personal_notes_plan")
      .update({ is_enabled: form.is_enabled, amount_minor: amount, currency: form.currency, billing_interval: form.billing_interval, trial_days: trial })
      .eq("id", true)
      .select("id");
    setSaving(false);
    if (error || !data?.length) return toast.error("Could not save the personal plan.");
    toast.success("Personal Sermon Notes plan saved.");
    queryClient.invalidateQueries({ queryKey: ["personal-notes-plan"] });
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Personal Sermon Notes</CardTitle>
        <CardDescription>
          A paid plan for people who are not members of any church. Sign-up page: {window.location.origin}/notes
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading || !form ? (
          <p className="text-sm text-muted-foreground">{isError ? "Could not load the personal plan." : "Loading..."}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Switch id="pn-enabled" checked={form.is_enabled} onCheckedChange={(v) => update("is_enabled", v)} />
              <Label htmlFor="pn-enabled">Open for new sign-ups and subscriptions</Label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="pn-price">Price</Label>
                <Input id="pn-price" type="number" min="1" max="1000" step="0.01" value={form.price} onChange={(e) => update("price", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pn-currency">Currency</Label>
                <Select value={form.currency} onValueChange={(v) => update("currency", v)}>
                  <SelectTrigger id="pn-currency"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gbp">GBP (£)</SelectItem>
                    <SelectItem value="usd">USD ($)</SelectItem>
                    <SelectItem value="eur">EUR (€)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pn-interval">Charged every</Label>
                <Select value={form.billing_interval} onValueChange={(v) => update("billing_interval", v)}>
                  <SelectTrigger id="pn-interval"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="month">Month</SelectItem>
                    <SelectItem value="year">Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pn-trial">Free trial (days)</Label>
                <Input id="pn-trial" type="number" min="0" max="60" step="1" value={form.trial_days} onChange={(e) => update("trial_days", e.target.value)} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Currently: {plan?.is_enabled ? formatPlanPrice(plan) : "switched off"}
              {plan?.is_enabled && plan.trial_days > 0 ? `, after a ${plan.trial_days}-day free trial (starts on email confirmation, no card up front)` : ""}.
              Changes apply to new subscribers; people already subscribed keep the price they started on.
            </p>
            <Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save personal plan"}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
