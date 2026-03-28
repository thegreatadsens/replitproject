import { useState, useMemo } from "react";
import { Calculator, TrendingUp, DollarSign, Percent, Package, RefreshCw } from "lucide-react";

interface CalcInputs {
  costPrice: string;
  sellingPrice: string;
  shippingCost: string;
  paymentFeePercent: string;
  platformCommission: string;
  taxRate: string;
  quantity: string;
}

const DEFAULT: CalcInputs = {
  costPrice: "10.00",
  sellingPrice: "29.99",
  shippingCost: "2.50",
  paymentFeePercent: "2.9",
  platformCommission: "0",
  taxRate: "0",
  quantity: "1",
};

function n(v: string): number {
  const parsed = parseFloat(v);
  return isNaN(parsed) ? 0 : parsed;
}

function fmt(v: number, dec = 2): string {
  return v.toFixed(dec);
}

function pct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
}

function StatCard({
  label,
  value,
  sub,
  positive,
  negative,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub?: string;
  positive?: boolean;
  negative?: boolean;
  icon?: React.ElementType;
}) {
  return (
    <div className={`rounded-xl border p-4 ${negative ? "border-destructive/40 bg-destructive/5" : positive ? "border-emerald-500/40 bg-emerald-500/5" : "border-border bg-card/50"}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{label}</span>
        {Icon && <Icon className={`w-4 h-4 ${negative ? "text-destructive" : positive ? "text-emerald-400" : "text-muted-foreground"}`} />}
      </div>
      <div className={`text-2xl font-display font-bold ${negative ? "text-destructive" : positive ? "text-emerald-400" : "text-white"}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}

function Field({ label, value, onChange, suffix = "$", step = "0.01" }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; step?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</label>
      <div className="relative">
        {suffix !== "%" && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">{suffix}</span>
        )}
        <input
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={e => onChange(e.target.value)}
          className={`w-full bg-background border border-border rounded-lg py-2.5 text-sm text-white focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-colors ${suffix !== "%" ? "pl-7 pr-3" : "pl-3 pr-7"}`}
        />
        {suffix === "%" && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">%</span>
        )}
      </div>
    </div>
  );
}

export default function ProfitCalculator() {
  const [inputs, setInputs] = useState<CalcInputs>(DEFAULT);

  const set = (key: keyof CalcInputs) => (val: string) => setInputs(p => ({ ...p, [key]: val }));

  const calc = useMemo(() => {
    const cost = n(inputs.costPrice);
    const price = n(inputs.sellingPrice);
    const shipping = n(inputs.shippingCost);
    const payFee = n(inputs.paymentFeePercent) / 100;
    const commission = n(inputs.platformCommission) / 100;
    const tax = n(inputs.taxRate) / 100;
    const qty = Math.max(1, Math.round(n(inputs.quantity)));

    const paymentFeeAmount = price * payFee;
    const commissionAmount = price * commission;
    const taxAmount = price * tax;

    const totalDeductions = shipping + paymentFeeAmount + commissionAmount + taxAmount;
    const grossProfit = price - cost;
    const netProfit = price - cost - totalDeductions;
    const netProfitTotal = netProfit * qty;
    const marginPct = price > 0 ? (netProfit / price) * 100 : 0;
    const markupPct = cost > 0 ? (grossProfit / cost) * 100 : 0;
    const breakEven = cost + totalDeductions;
    const roi = cost > 0 ? (netProfit / cost) * 100 : 0;

    const breakpoints = [1, 5, 10, 25, 50, 100].map(q => ({
      qty: q,
      revenue: price * q,
      totalCost: (cost + totalDeductions) * q,
      profit: netProfit * q,
      margin: marginPct,
    }));

    return {
      grossProfit, netProfit, netProfitTotal, marginPct, markupPct,
      breakEven, roi, paymentFeeAmount, commissionAmount, taxAmount,
      totalDeductions, price, qty, breakpoints,
    };
  }, [inputs]);

  const reset = () => setInputs(DEFAULT);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-white flex items-center gap-2">
            <Calculator className="w-6 h-6 text-primary" />
            Profit Calculator
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Calculate net profit, margins and break-even for your products</p>
        </div>
        <button onClick={reset} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border text-muted-foreground hover:text-white hover:border-white/20 text-sm transition-colors">
          <RefreshCw className="w-4 h-4" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ── Inputs ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Package className="w-4 h-4 text-primary" />
              Product Costs
            </h2>
            <div className="space-y-3">
              <Field label="Cost Price (What you pay supplier)" value={inputs.costPrice} onChange={set("costPrice")} />
              <Field label="Selling Price (What customer pays)" value={inputs.sellingPrice} onChange={set("sellingPrice")} />
              <Field label="Shipping / Packaging Cost" value={inputs.shippingCost} onChange={set("shippingCost")} />
              <Field label="Quantity" value={inputs.quantity} onChange={set("quantity")} suffix="qty" step="1" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Percent className="w-4 h-4 text-primary" />
              Fees & Taxes
            </h2>
            <div className="space-y-3">
              <Field label="Payment Gateway Fee (Stripe ~2.9%)" value={inputs.paymentFeePercent} onChange={set("paymentFeePercent")} suffix="%" />
              <Field label="Platform Commission %" value={inputs.platformCommission} onChange={set("platformCommission")} suffix="%" />
              <Field label="Tax Rate %" value={inputs.taxRate} onChange={set("taxRate")} suffix="%" />
            </div>
          </div>
        </div>

        {/* ── Results ── */}
        <div className="lg:col-span-3 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Net Profit / Unit"
              value={`$${fmt(calc.netProfit)}`}
              sub={`Gross: $${fmt(calc.grossProfit)}`}
              positive={calc.netProfit > 0}
              negative={calc.netProfit < 0}
              icon={DollarSign}
            />
            <StatCard
              label="Profit Margin"
              value={`${fmt(calc.marginPct, 1)}%`}
              sub={`Markup: ${fmt(calc.markupPct, 1)}%`}
              positive={calc.marginPct >= 20}
              negative={calc.marginPct < 0}
              icon={Percent}
            />
            <StatCard
              label={`Net Profit × ${calc.qty}`}
              value={`$${fmt(calc.netProfitTotal)}`}
              sub={`Revenue: $${fmt(calc.price * calc.qty)}`}
              positive={calc.netProfitTotal > 0}
              negative={calc.netProfitTotal < 0}
              icon={TrendingUp}
            />
            <StatCard
              label="ROI"
              value={`${fmt(calc.roi, 1)}%`}
              sub={`Break-even: $${fmt(calc.breakEven)}`}
              positive={calc.roi > 0}
              negative={calc.roi < 0}
            />
          </div>

          {/* Fee breakdown */}
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Deductions Breakdown</h3>
            <div className="space-y-2">
              {[
                { label: "Cost Price", value: n(inputs.costPrice), color: "text-red-400" },
                { label: `Payment Fee (${inputs.paymentFeePercent}%)`, value: calc.paymentFeeAmount, color: "text-orange-400" },
                { label: `Commission (${inputs.platformCommission}%)`, value: calc.commissionAmount, color: "text-yellow-400" },
                { label: "Shipping", value: n(inputs.shippingCost), color: "text-amber-400" },
                { label: `Tax (${inputs.taxRate}%)`, value: calc.taxAmount, color: "text-purple-400" },
              ].map(item => (
                <div key={item.label} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className={item.color}>${fmt(item.value)}</span>
                </div>
              ))}
              <div className="border-t border-border pt-2 mt-2 flex items-center justify-between text-sm font-semibold">
                <span className="text-white">Net Profit</span>
                <span className={calc.netProfit >= 0 ? "text-emerald-400" : "text-destructive"}>
                  ${fmt(calc.netProfit)} ({pct(calc.marginPct)})
                </span>
              </div>
            </div>
          </div>

          {/* Bulk table */}
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Bulk Profit Table</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground border-b border-border">
                    <th className="text-left pb-2 font-medium">Qty</th>
                    <th className="text-right pb-2 font-medium">Revenue</th>
                    <th className="text-right pb-2 font-medium">Total Cost</th>
                    <th className="text-right pb-2 font-medium">Profit</th>
                    <th className="text-right pb-2 font-medium">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.breakpoints.map(row => (
                    <tr key={row.qty} className="border-b border-border/50 last:border-0">
                      <td className="py-2 text-white font-medium">{row.qty}</td>
                      <td className="py-2 text-right text-muted-foreground">${fmt(row.revenue)}</td>
                      <td className="py-2 text-right text-muted-foreground">${fmt(row.totalCost)}</td>
                      <td className={`py-2 text-right font-semibold ${row.profit >= 0 ? "text-emerald-400" : "text-destructive"}`}>
                        ${fmt(row.profit)}
                      </td>
                      <td className="py-2 text-right text-muted-foreground">{fmt(row.margin, 1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
