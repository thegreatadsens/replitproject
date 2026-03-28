import { useState, useEffect } from "react";
import { useAdminGetConfig, useAdminUpdateConfig, useAdminListSections, useAdminUpdateSections, getAdminGetConfigQueryKey, getAdminListSectionsQueryKey } from "@workspace/api-client-react";
import type { AppSection } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { Store, Save, ToggleLeft, ToggleRight, RefreshCw, Globe, Smartphone, Landmark, Zap } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface BankDetails {
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  swiftCode: string;
  branch: string;
}

interface AutomationConfig {
  abandonedCartPush: boolean;
  wishlistPriceDrop: boolean;
  reviewRequest: boolean;
  supplierTrackingPush: boolean;
}

const EMPTY_BANK: BankDetails = { bankName: '', accountTitle: '', accountNumber: '', iban: '', swiftCode: '', branch: '' };

const DEFAULT_AUTOMATION: AutomationConfig = {
  abandonedCartPush: true,
  wishlistPriceDrop: true,
  reviewRequest: true,
  supplierTrackingPush: true,
};

export default function Settings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();

  const { data: config, isLoading: configLoading } = useAdminGetConfig({ request: reqOpts });
  const { data: sectionsData, isLoading: sectionsLoading } = useAdminListSections({ request: reqOpts });
  const updateConfig = useAdminUpdateConfig({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminGetConfigQueryKey() }) } });
  const updateSections = useAdminUpdateSections({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListSectionsQueryKey() }) } });

  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [sections, setSections] = useState<AppSection[]>([]);
  const [storeChanged, setStoreChanged] = useState(false);
  const [sectionsChanged, setSectionsChanged] = useState(false);
  const [bank, setBank] = useState<BankDetails>(EMPTY_BANK);
  const [bankChanged, setBankChanged] = useState(false);
  const [automation, setAutomation] = useState<AutomationConfig>(DEFAULT_AUTOMATION);
  const [automationChanged, setAutomationChanged] = useState(false);

  useEffect(() => {
    if (config) {
      setStoreName(config.store?.name ?? '');
      setTagline(config.store?.tagline ?? '');
      setSupportEmail(config.store?.contactEmail ?? '');
      setSupportPhone(config.store?.contactPhone ?? '');
      const bd = (config as unknown as Record<string, unknown>).bankDetails as BankDetails | undefined;
      if (bd) setBank({ bankName: bd.bankName ?? '', accountTitle: bd.accountTitle ?? '', accountNumber: bd.accountNumber ?? '', iban: bd.iban ?? '', swiftCode: bd.swiftCode ?? '', branch: bd.branch ?? '' });
      const auto = (config as unknown as Record<string, unknown>).automation as AutomationConfig | undefined;
      if (auto) setAutomation({ ...DEFAULT_AUTOMATION, ...auto });
    }
  }, [config]);

  useEffect(() => {
    if (sectionsData) setSections(sectionsData as AppSection[]);
  }, [sectionsData]);

  const saveStore = () => {
    if (!config) return;
    updateConfig.mutate({ data: {
      ...config,
      store: { ...config.store, name: storeName, tagline: tagline || null, contactEmail: supportEmail || null, contactPhone: supportPhone || null },
    }}, {
      onSuccess: () => { setStoreChanged(false); toast({ title: 'Store settings saved!' }); },
    });
  };

  const saveBank = () => {
    if (!config) return;
    updateConfig.mutate({ data: { ...config, bankDetails: bank } as Parameters<typeof updateConfig.mutate>[0]['data'] }, {
      onSuccess: () => { setBankChanged(false); toast({ title: 'Bank details saved!' }); },
    });
  };

  const setB = (key: keyof BankDetails) => (val: string) => { setBank(p => ({ ...p, [key]: val })); setBankChanged(true); };

  const toggleAutomation = (key: keyof AutomationConfig) => {
    setAutomation(prev => ({ ...prev, [key]: !prev[key] }));
    setAutomationChanged(true);
  };

  const saveAutomation = () => {
    if (!config) return;
    updateConfig.mutate({ data: { ...config, automation } as Parameters<typeof updateConfig.mutate>[0]['data'] }, {
      onSuccess: () => { setAutomationChanged(false); toast({ title: 'Automation settings saved!' }); },
    });
  };

  const saveSections = () => {
    updateSections.mutate({ data: sections }, {
      onSuccess: () => { setSectionsChanged(false); toast({ title: 'Home sections updated!' }); },
    });
  };

  const toggleSection = (key: string) => {
    setSections(prev => prev.map(s => s.key === key ? { ...s, isVisible: !s.isVisible } : s));
    setSectionsChanged(true);
  };

  const updateSectionLimit = (key: string, limit: number) => {
    setSections(prev => prev.map(s => s.key === key ? { ...s, productLimit: limit } : s));
    setSectionsChanged(true);
  };

  const isLoading = configLoading || sectionsLoading;

  if (isLoading) return <div className="bg-card border border-border rounded-2xl"><LoadingState /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Store Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configure your store information and mobile app appearance</p>
      </div>

      {/* Store Info */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-white font-semibold flex items-center gap-2">
            <Store className="w-4 h-4 text-primary" /> Store Information
          </h3>
          {storeChanged && (
            <button
              onClick={saveStore}
              disabled={updateConfig.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {updateConfig.isPending ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Store Name</label>
            <input
              type="text"
              value={storeName}
              onChange={e => { setStoreName(e.target.value); setStoreChanged(true); }}
              className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={e => { setTagline(e.target.value); setStoreChanged(true); }}
              className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Support Email</label>
            <input
              type="email"
              value={supportEmail}
              onChange={e => { setSupportEmail(e.target.value); setStoreChanged(true); }}
              className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Support Phone</label>
            <input
              type="tel"
              value={supportPhone}
              onChange={e => { setSupportPhone(e.target.value); setStoreChanged(true); }}
              className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* Home Sections */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-primary" /> Home Screen Sections
            </h3>
            <p className="text-muted-foreground text-xs mt-0.5">Control what sections appear on the mobile app home screen</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> Live in 60s
            </span>
            {sectionsChanged && (
              <button
                onClick={saveSections}
                disabled={updateSections.isPending}
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50"
              >
                <Save className="w-4 h-4" /> {updateSections.isPending ? 'Saving...' : 'Save'}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {sections.map(section => (
            <div key={section.key} className={`flex items-center justify-between p-4 rounded-xl border transition-all ${section.isVisible ? 'border-border bg-background/30' : 'border-border/50 opacity-60'}`}>
              <div className="flex items-center gap-3">
                <button onClick={() => toggleSection(section.key)} className="transition-colors">
                  {section.isVisible
                    ? <ToggleRight className="w-6 h-6 text-primary" />
                    : <ToggleLeft className="w-6 h-6 text-muted-foreground" />}
                </button>
                <div>
                  <p className="text-white text-sm font-medium">{section.label}</p>
                  <p className="text-muted-foreground text-xs capitalize">{section.key.replace('_', ' ')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Products:</label>
                <select
                  value={section.productLimit}
                  onChange={e => updateSectionLimit(section.key, parseInt(e.target.value))}
                  className="bg-card border border-border text-white rounded-lg px-2 py-1 text-xs focus:outline-none"
                >
                  {[4, 6, 8, 10, 12].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bank Transfer Details */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Landmark className="w-4 h-4 text-primary" /> Bank Transfer Details
            </h3>
            <p className="text-muted-foreground text-xs mt-0.5">Shown to customers who choose Bank Transfer at checkout</p>
          </div>
          {bankChanged && (
            <button
              onClick={saveBank}
              disabled={updateConfig.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {updateConfig.isPending ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {([
            { key: 'bankName', label: 'Bank Name', placeholder: 'e.g. HBL, Meezan Bank' },
            { key: 'accountTitle', label: 'Account Title', placeholder: 'e.g. MobiShop Pvt Ltd' },
            { key: 'accountNumber', label: 'Account Number', placeholder: 'e.g. 0001234567890101' },
            { key: 'iban', label: 'IBAN', placeholder: 'e.g. PK36ALFA0001234567890101' },
            { key: 'swiftCode', label: 'SWIFT / BIC Code', placeholder: 'e.g. ALFAPKKA' },
            { key: 'branch', label: 'Branch', placeholder: 'e.g. Gulshan-e-Iqbal, Karachi' },
          ] as { key: keyof BankDetails; label: string; placeholder: string }[]).map(f => (
            <div key={f.key}>
              <label className="text-xs text-muted-foreground mb-1 block">{f.label}</label>
              <input
                type="text"
                value={bank[f.key]}
                onChange={e => setB(f.key)(e.target.value)}
                placeholder={f.placeholder}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Automation */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" /> Smart Automation
            </h3>
            <p className="text-muted-foreground text-xs mt-0.5">Push notification automation jobs — changes apply within 60 seconds</p>
          </div>
          {automationChanged && (
            <button
              onClick={saveAutomation}
              disabled={updateConfig.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {updateConfig.isPending ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>

        <div className="space-y-3">
          {([
            { key: 'abandonedCartPush' as const, label: 'Abandoned Cart Reminders', desc: 'Push carts idle for 24+ hours to remind users to complete purchase' },
            { key: 'wishlistPriceDrop' as const, label: 'Wishlist Price Drop Alerts', desc: 'Notify users when a wishlist item drops 10%+ in price (daily check)' },
            { key: 'reviewRequest' as const, label: 'Post-Delivery Review Requests', desc: 'Ask for a review 2 days after an order is marked delivered' },
            { key: 'supplierTrackingPush' as const, label: 'Order Status Push Alerts', desc: 'Notify customers when dropship order status changes (shipped / delivered)' },
          ]).map(item => (
            <div key={item.key} className={`flex items-center justify-between p-4 rounded-xl border transition-all ${automation[item.key] ? 'border-border bg-background/30' : 'border-border/50 opacity-60'}`}>
              <div className="flex items-center gap-3">
                <button onClick={() => toggleAutomation(item.key)} className="transition-colors shrink-0">
                  {automation[item.key]
                    ? <ToggleRight className="w-6 h-6 text-primary" />
                    : <ToggleLeft className="w-6 h-6 text-muted-foreground" />}
                </button>
                <div>
                  <p className="text-white text-sm font-medium">{item.label}</p>
                  <p className="text-muted-foreground text-xs">{item.desc}</p>
                </div>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full border shrink-0 ml-3 ${automation[item.key] ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-muted/20 text-muted-foreground border-border'}`}>
                {automation[item.key] ? 'Active' : 'Off'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Platform Info */}
      <div className="bg-card border border-border rounded-2xl p-5">
        <h3 className="text-white font-semibold flex items-center gap-2 mb-4">
          <Globe className="w-4 h-4 text-primary" /> Platform Information
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: 'Admin Panel', value: 'MobiShop v1.0', status: 'live' },
            { label: 'Mobile App', value: 'Expo / React Native', status: 'live' },
            { label: 'Remote Config', value: 'Refresh: 60s', status: 'live' },
          ].map(item => (
            <div key={item.label} className="bg-background border border-border rounded-xl p-4">
              <p className="text-muted-foreground text-xs">{item.label}</p>
              <p className="text-white font-medium mt-1">{item.value}</p>
              <span className="mt-2 inline-block text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded-full">{item.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
