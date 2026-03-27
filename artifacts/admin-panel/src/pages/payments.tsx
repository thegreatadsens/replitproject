import { useState, useEffect } from "react";
import { useAdminListPaymentGateways, useAdminUpdatePaymentGateways, getAdminListPaymentGatewaysQueryKey } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { CreditCard, Save, Globe } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type Gateway = { id: string; name: string; countries: string[]; isEnabled: boolean; sortOrder: number };

const GATEWAY_INFO: Record<string, { icon: string; color: string; desc: string }> = {
  stripe: { icon: '💳', color: '#635BFF', desc: 'Accept credit/debit cards globally via Stripe' },
  jazzcash: { icon: '📱', color: '#E91E63', desc: 'Mobile wallet payments for Pakistan (JazzCash)' },
  easypaisa: { icon: '📲', color: '#00A651', desc: 'Mobile wallet payments for Pakistan (Easypaisa)' },
  cod: { icon: '💵', color: '#F59E0B', desc: 'Cash on delivery — collect payment on arrival' },
  bank_transfer: { icon: '🏦', color: '#3B82F6', desc: 'Direct bank account transfer' },
};

const COUNTRY_MAP: Record<string, string[]> = {
  stripe: ['US', 'UK', 'EU', 'CA', 'AU'],
  jazzcash: ['PK'],
  easypaisa: ['PK'],
  cod: ['PK', 'ALL'],
  bank_transfer: ['ALL'],
};

export default function Payments() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();
  const queryKey = getAdminListPaymentGatewaysQueryKey();

  const { data, isLoading } = useAdminListPaymentGateways({ request: reqOpts });
  const updateGateways = useAdminUpdatePaymentGateways({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });

  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (data) setGateways(data as Gateway[]);
  }, [data]);

  const toggle = (id: string) => {
    setGateways(prev => prev.map(g => g.id === id ? { ...g, isEnabled: !g.isEnabled } : g));
    setHasChanges(true);
  };

  const saveChanges = () => {
    updateGateways.mutate({ data: gateways }, {
      onSuccess: () => { setHasChanges(false); toast({ title: 'Payment gateways saved!' }); },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Payment Gateways</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure which payment methods are available at checkout</p>
        </div>
        {hasChanges && (
          <button
            onClick={saveChanges}
            disabled={updateGateways.isPending}
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {updateGateways.isPending ? 'Saving...' : 'Save Changes'}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="bg-card border border-border rounded-2xl"><LoadingState /></div>
      ) : (
        <div className="space-y-3">
          {gateways.map((gateway, i) => {
            const info = GATEWAY_INFO[gateway.id] ?? { icon: '💳', color: '#6B7280', desc: 'Payment gateway' };
            return (
              <div key={gateway.id} className={`bg-card border rounded-2xl p-5 transition-all ${gateway.isEnabled ? 'border-border' : 'border-border/50 opacity-60'}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0" style={{ backgroundColor: info.color + '15' }}>
                      {info.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-white font-semibold">{gateway.name}</h4>
                        {gateway.isEnabled && (
                          <span className="text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded-full">Active</span>
                        )}
                      </div>
                      <p className="text-muted-foreground text-sm mt-0.5">{info.desc}</p>
                      {gateway.countries.length > 0 && (
                        <div className="flex items-center gap-1 mt-2">
                          <Globe className="w-3 h-3 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">{gateway.countries.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => toggle(gateway.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${gateway.isEnabled ? 'bg-primary' : 'bg-border'}`}
                  >
                    <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform ring-0 transition duration-200 ease-in-out ${gateway.isEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl p-5">
        <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-primary" /> Regional Payment Guide
        </h3>
        <div className="space-y-2">
          {[
            { region: '🇵🇰 Pakistan', methods: 'JazzCash, Easypaisa, COD, Bank Transfer' },
            { region: '🌍 US / UK / EU', methods: 'Stripe (Credit/Debit Cards)' },
            { region: '🌐 Worldwide', methods: 'Stripe, COD (where available)' },
          ].map(r => (
            <div key={r.region} className="flex justify-between items-center py-2 border-b border-border/50 last:border-0">
              <span className="text-white text-sm">{r.region}</span>
              <span className="text-muted-foreground text-sm">{r.methods}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
