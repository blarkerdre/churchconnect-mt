import React, { useState, useMemo } from "react";
import { csvSafeCell } from "@/lib/csv-safe";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/components/ui/use-toast";
import { format, parseISO } from "date-fns";
import { Loader2, Plus, Users, Church, Baby, UserCheck, Paperclip, FileText, Printer, BarChart3, Pencil, Trash2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { useAppSetting } from "@/hooks/useAppSetting";
import ReportAttachments from "@/components/reports/ReportAttachments";
import { useSubFeature } from "@/hooks/useSubFeature";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import PrintReportButton from "@/components/PrintReportButton";
import ModuleTour from "@/components/tour/ModuleTour";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { formatDateTime } from "@/lib/utils";

const DEFAULT_SERVICE_TYPES = ["Sunday Service", "Midweek Service", "Special Program", "Thanksgiving Service", "Other"];

const emptyForm = {
  service_type: "Sunday Service",
  service_date: format(new Date(), "yyyy-MM-dd"),
  title: "",
  adult_male: "",
  adult_female: "",
  children: "",
  teens: "",
  converts: "",
  first_timers: "",
  testimonies: "",
  cars: "",
  notes: "",
  recorded_by: "",
};

export default function ChurchAttendance() {
  const confirmDelete = useConfirmDelete();
  const { data: SERVICE_TYPES } = useAppSetting("service_types", DEFAULT_SERVICE_TYPES);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [filterType, setFilterType] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [expandedRow, setExpandedRow] = useState(null);
  const { user, isAdmin, isUnitLeader } = useAuth();
  const qc = useQueryClient();
  const { tenantId, scopeQuery, withTenant } = useTenantQuery();
  const { enabled: canRecordAttendance } = useSubFeature("church_attendance.record");

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["church-attendance-reports", filterType, tenantId],
    queryFn: async () => {
      let q = supabase
        .from("church_attendance_reports")
        .select("*")
        .order("service_date", { ascending: false });
      if (filterType !== "all") q = q.eq("service_type", filterType);
      const { data, error } = await scopeQuery(q);
      if (error) throw error;
      return data;
    },
  });

  // Members of this church, used for the "Recorded by" dropdown and name resolution
  const { data: recorderMembers = [] } = useQuery({
    queryKey: ["church-attendance-recorders", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("members")
        .select("id, user_id, first_name, last_name")
        .eq("tenant_id", tenantId)
        .not("user_id", "is", null)
        .order("first_name");
      if (error) throw error;
      return data || [];
    },
  });

  const recorderNameMap = useMemo(() => {
    const m = {};
    recorderMembers.forEach((p) => {
      if (p.user_id) m[p.user_id] = [p.first_name, p.last_name].filter(Boolean).join(" ") || "-";
    });
    return m;
  }, [recorderMembers]);

  const recorderOptions = useMemo(() => {
    const list = recorderMembers
      .filter((p) => p.user_id)
      .map((p) => ({ user_id: p.user_id, name: [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unnamed member" }));
    if (user?.id && !list.some((o) => o.user_id === user.id)) {
      list.unshift({ user_id: user.id, name: "You" });
    }
    return list;
  }, [recorderMembers, user?.id]);

  const recorderName = (id) => (id ? recorderNameMap[id] || (id === user?.id ? "You" : "-") : "-");



  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      const { error } = await supabase.from("church_attendance_reports").insert(withTenant(payload));
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["church-attendance-reports"] });
      toast({ title: "Attendance report saved" });
      setForm(emptyForm);
      setEditingId(null);
      setOpen(false);
    },
    onError: (err) => toast({ title: "Error saving report", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      const { error } = await supabase
        .from("church_attendance_reports")
        .update(payload)
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["church-attendance-reports"] });
      toast({ title: "Attendance report updated" });
      setForm(emptyForm);
      setEditingId(null);
      setOpen(false);
    },
    onError: (err) => toast({ title: "Error updating report", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase
        .from("church_attendance_reports")
        .delete()
        .eq("id", id)
        .eq("tenant_id", tenantId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["church-attendance-reports"] });
      toast({ title: "Attendance report deleted" });
    },
    onError: (err) => toast({ title: "Error deleting report", description: err.message, variant: "destructive" }),
  });

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      service_type: r.service_type || "Sunday Service",
      service_date: r.service_date || format(new Date(), "yyyy-MM-dd"),
      title: r.title || "",
      adult_male: String(r.adult_male ?? ""),
      adult_female: String(r.adult_female ?? ""),
      children: String(r.children ?? ""),
      teens: String(r.teens ?? ""),
      converts: String(r.converts ?? ""),
      first_timers: String(r.first_timers ?? ""),
      testimonies: String(r.testimonies ?? ""),
      cars: String(r.cars ?? ""),
      notes: r.notes || "",
      recorded_by: r.recorded_by || user?.id || "",
    });
    setOpen(true);
  };

  const handleDialogOpenChange = (v) => {
    setOpen(v);
    if (!v) {
      setEditingId(null);
      setForm(emptyForm);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.service_date) {
      toast({ title: "Please select a date", variant: "destructive" });
      return;
    }
    const adultMale = parseInt(form.adult_male) || 0;
    const adultFemale = parseInt(form.adult_female) || 0;
    const children = parseInt(form.children) || 0;
    const teens = parseInt(form.teens) || 0;
    const converts = parseInt(form.converts) || 0;
    const first_timers = parseInt(form.first_timers) || 0;
    const testimonies = parseInt(form.testimonies) || 0;
    const cars = parseInt(form.cars) || 0;
    const payload = {
      service_type: form.service_type,
      service_date: form.service_date,
      title: form.title || null,
      adult_male: adultMale,
      adult_female: adultFemale,
      children,
      teens,
      converts,
      first_timers,
      testimonies,
      cars,
      total_attendance: adultMale + adultFemale + children + teens,
      notes: form.notes || null,
      recorded_by: form.recorded_by || user?.id || null,
    };
    if (editingId) {
      updateMutation.mutate({ id: editingId, payload });
    } else {
      saveMutation.mutate(payload);
    }
  };

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const totalFromForm =
    (parseInt(form.adult_male) || 0) +
    (parseInt(form.adult_female) || 0) +
    (parseInt(form.children) || 0) +
    (parseInt(form.teens) || 0);

  // Client-side date filtering
  const filteredReports = reports.filter(r =>
    (!dateFrom || r.service_date >= dateFrom) && (!dateTo || r.service_date <= dateTo)
  );

  // Summary stats
  const totalServices = filteredReports.length;
  const totalAttendance = filteredReports.reduce((s, r) => s + r.total_attendance, 0);
  const totalAdultMale = filteredReports.reduce((s, r) => s + r.adult_male, 0);
  const totalAdultFemale = filteredReports.reduce((s, r) => s + r.adult_female, 0);
  const totalChildren = filteredReports.reduce((s, r) => s + r.children, 0);
  const totalTeens = filteredReports.reduce((s, r) => s + r.teens, 0);
  const totalConverts = filteredReports.reduce((s, r) => s + (r.converts || 0), 0);
  const totalFirstTimers = filteredReports.reduce((s, r) => s + (r.first_timers || 0), 0);
  const totalTestimonies = filteredReports.reduce((s, r) => s + (r.testimonies || 0), 0);
  const totalCars = filteredReports.reduce((s, r) => s + (r.cars || 0), 0);

  // Chart data - sorted chronologically, last 20 services
  const chartData = useMemo(() => {
    const sorted = [...filteredReports].sort((a, b) => a.service_date.localeCompare(b.service_date));
    return sorted.slice(-20).map(r => ({
      date: format(parseISO(r.service_date), "dd MMM"),
      "Adult Male": r.adult_male,
      "Adult Female": r.adult_female,
      "Children": r.children,
      "Teens": r.teens,
      "Total": r.total_attendance,
    }));
  }, [filteredReports]);

  const downloadCSV = () => {
    const headers = ["Date", "Service Type", "Title", "Adult Male", "Adult Female", "Children", "Teens", "Converts", "First Timers", "Testimonies", "Cars", "Total", "Recorded by", "Recorded on", "Notes"];
    const rows = filteredReports.map(r => [
      r.service_date, r.service_type, r.title || "", r.adult_male, r.adult_female, r.children, r.teens,
      r.converts || 0, r.first_timers || 0, r.testimonies || 0, r.cars || 0,
      r.total_attendance, recorderName(r.recorded_by), formatDateTime(r.created_at), r.notes || ""
    ]);
    const csv = [headers.join(","), ...rows.map(r => r.map(c => csvSafeCell(c)).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "church-attendance-report.csv";
    a.click();
  };

  const buildPrintRows = () => ({
    title: "Church Attendance Report",
    headers: ["Date", "Service Type", "Title", "Adult M", "Adult F", "Children", "Teens", "Converts", "First Timers", "Testimonies", "Cars", "Total", "Recorded by", "Recorded on"],
    rows: filteredReports.map(r => [
      format(parseISO(r.service_date), "dd MMM yyyy"), r.service_type, r.title || "-",
      r.adult_male, r.adult_female, r.children, r.teens,
      r.converts || 0, r.first_timers || 0, r.testimonies || 0, r.cars || 0,
      r.total_attendance, recorderName(r.recorded_by), formatDateTime(r.created_at)
    ]),
  });

  if (isLoading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
    <ModuleTour tourId="church-attendance-v1" />
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
            <Church className="h-5 w-5 text-primary" /> Church Attendance
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Record and track total church service attendance</p>
        </div>
        {canRecordAttendance && (
          <Dialog open={open} onOpenChange={handleDialogOpenChange}>
            <DialogTrigger asChild>
              <Button data-tour="ca-new-report" size="sm" className="gap-1.5"><Plus className="h-4 w-4" /> Record Attendance</Button>
            </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? "Edit Church Attendance" : "Record Church Attendance"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Service Type</Label>
                  <Select value={form.service_type} onValueChange={(v) => set("service_type", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SERVICE_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Date *</Label>
                  <Input type="date" value={form.service_date} onChange={(e) => set("service_date", e.target.value)} />
                </div>
                <div className="col-span-2">
                  <Label>Title (optional)</Label>
                  <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. 1st Service, Shiloh Day 2" />
                </div>
                {isAdmin && recorderOptions.length > 0 && (
                  <div className="col-span-2">
                    <Label>Recorded by</Label>
                    <Select value={form.recorded_by || user?.id || ""} onValueChange={(v) => set("recorded_by", v)}>
                      <SelectTrigger><SelectValue placeholder="Select who recorded this..." /></SelectTrigger>
                      <SelectContent>
                        {recorderOptions.map((o) => (
                          <SelectItem key={o.user_id} value={o.user_id}>{o.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="border rounded-lg p-3 space-y-3 bg-muted/30">
                <p className="text-sm font-semibold text-foreground flex items-center gap-2"><Users className="h-4 w-4" /> Attendance Breakdown</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Adult Male</Label>
                    <Input type="number" min="0" value={form.adult_male} onChange={(e) => set("adult_male", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Adult Female</Label>
                    <Input type="number" min="0" value={form.adult_female} onChange={(e) => set("adult_female", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Children</Label>
                    <Input type="number" min="0" value={form.children} onChange={(e) => set("children", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Teens</Label>
                    <Input type="number" min="0" value={form.teens} onChange={(e) => set("teens", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Converts</Label>
                    <Input type="number" min="0" value={form.converts} onChange={(e) => set("converts", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">First Timers</Label>
                    <Input type="number" min="0" value={form.first_timers} onChange={(e) => set("first_timers", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Testimonies</Label>
                    <Input type="number" min="0" value={form.testimonies} onChange={(e) => set("testimonies", e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Cars</Label>
                    <Input type="number" min="0" value={form.cars} onChange={(e) => set("cars", e.target.value)} />
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">Total Attendance</Label>
                    <span className="text-lg font-bold text-primary">{totalFromForm}</span>
                  </div>
                </div>
              </div>

              <div>
                <Label>Notes</Label>
                <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} />
              </div>

              <Button type="submit" className="w-full" disabled={saveMutation.isPending || updateMutation.isPending}>
                {(saveMutation.isPending || updateMutation.isPending) ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {editingId ? "Update Report" : "Save Report"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-foreground">{totalServices}</p><p className="text-xs text-muted-foreground">Services</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-primary">{totalAttendance}</p><p className="text-xs text-muted-foreground">Total</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-chart-3">{totalAdultMale}</p><p className="text-xs text-muted-foreground">Adult Male</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-accent">{totalAdultFemale}</p><p className="text-xs text-muted-foreground">Adult Female</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-orange-500">{totalChildren}</p><p className="text-xs text-muted-foreground">Children</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-violet-500">{totalTeens}</p><p className="text-xs text-muted-foreground">Teens</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-emerald-600">{totalConverts}</p><p className="text-xs text-muted-foreground">Converts</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-sky-600">{totalFirstTimers}</p><p className="text-xs text-muted-foreground">First Timers</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-pink-600">{totalTestimonies}</p><p className="text-xs text-muted-foreground">Testimonies</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-slate-600">{totalCars}</p><p className="text-xs text-muted-foreground">Cars</p></CardContent></Card>
      </div>

      {/* Attendance Trend Chart */}
      {chartData.length >= 2 && (
        <Card data-tour="ca-trends" className="border-0 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-display flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" /> Attendance Trends
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Adult Male" fill="hsl(var(--chart-3))" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Adult Female" fill="hsl(var(--accent))" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Children" fill="hsl(30, 90%, 55%)" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Teens" fill="hsl(270, 60%, 55%)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter + Table */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base font-display">Attendance Records</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {(isAdmin || isUnitLeader) && (
                <>
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Services</SelectItem>
                      {SERVICE_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-36" placeholder="From" />
                  <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-36" placeholder="To" />
                  {filteredReports.length > 0 && (
                    <>
                      <Button variant="outline" size="sm" onClick={downloadCSV}>
                        <FileText className="h-4 w-4 mr-1" /> Download
                      </Button>
                      <PrintReportButton buildRows={buildPrintRows} label="Print" />
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredReports.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No church attendance reports found</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead className="text-center">Adult M</TableHead>
                    <TableHead className="text-center">Adult F</TableHead>
                    <TableHead className="text-center">Children</TableHead>
                    <TableHead className="text-center">Teens</TableHead>
                    <TableHead className="text-center">Converts</TableHead>
                    <TableHead className="text-center">First Timers</TableHead>
                    <TableHead className="text-center">Testimonies</TableHead>
                    <TableHead className="text-center">Cars</TableHead>
                     <TableHead className="text-center">Total</TableHead>
                     <TableHead className="hidden md:table-cell">Recorded by</TableHead>
                     <TableHead className="hidden md:table-cell">Recorded on</TableHead>
                     <TableHead className="w-10"></TableHead>
                   </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReports.map((r) => (
                    <React.Fragment key={r.id}>
                      <TableRow>
                        <TableCell className="text-sm">
                          {format(parseISO(r.service_date), "dd MMM yyyy")}
                          <span className="block md:hidden text-[11px] text-muted-foreground mt-0.5">
                            {recorderName(r.recorded_by)} · {formatDateTime(r.created_at)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-xs">{r.service_type}</Badge>
                          {r.title && <span className="block text-xs text-muted-foreground mt-0.5">{r.title}</span>}
                        </TableCell>
                        <TableCell className="text-center">{r.adult_male}</TableCell>
                        <TableCell className="text-center">{r.adult_female}</TableCell>
                        <TableCell className="text-center">{r.children}</TableCell>
                        <TableCell className="text-center">{r.teens}</TableCell>
                        <TableCell className="text-center">{r.converts || 0}</TableCell>
                        <TableCell className="text-center">{r.first_timers || 0}</TableCell>
                        <TableCell className="text-center">{r.testimonies || 0}</TableCell>
                        <TableCell className="text-center">{r.cars || 0}</TableCell>
                        <TableCell className="text-center font-semibold">{r.total_attendance}</TableCell>
                        <TableCell className="hidden md:table-cell text-sm">{recorderName(r.recorded_by)}</TableCell>
                        <TableCell className="hidden md:table-cell text-xs">
                          {formatDateTime(r.created_at)}
                          {r.updated_at && r.created_at && new Date(r.updated_at) - new Date(r.created_at) > 60000 && (
                            <span className="block text-[11px] text-muted-foreground">edited {formatDateTime(r.updated_at)}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-0.5 justify-end">
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setExpandedRow(expandedRow === r.id ? null : r.id)} title="Attachments">
                              <Paperclip className="h-3.5 w-3.5" />
                            </Button>
                            {isAdmin && (
                              <>
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(r)} title="Edit">
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={async () => {
                                    if (await confirmDelete({ title: "Delete attendance report", description: "This attendance report will be permanently deleted." })) {
                                      deleteMutation.mutate(r.id);
                                    }
                                  }}
                                  title="Delete"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandedRow === r.id && (
                        <TableRow>
                          <TableCell colSpan={14} className="bg-muted/20 p-3">
                            <ReportAttachments relatedTable="church_attendance_reports" relatedId={r.id} />
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
