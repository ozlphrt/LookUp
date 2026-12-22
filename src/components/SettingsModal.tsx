import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Monitor, Moon, Radar, Ruler, Sun, X } from 'lucide-react';
import type { RadarRadiusNm, ThemePreference, UserSettings } from '../types/flight';

interface SettingsModalProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onClose: () => void;
}

const RADIUS_OPTIONS: RadarRadiusNm[] = [25, 50, 100, 150];

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; sub: string; icon: typeof Moon }> = [
  { value: 'dark', label: 'Midnight', sub: 'Dark aviation', icon: Moon },
  { value: 'light', label: 'Alpine', sub: 'Light daylight', icon: Sun },
  { value: 'system', label: 'System', sub: 'Match device', icon: Monitor },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const [showKey, setShowKey] = useState(false);

  return (
    <div
      className="fixed inset-0 z-[900] pointer-events-auto bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Radar Settings"
    >
      <div
        className="lu-modal-surface rounded-[28px] w-full max-w-md max-h-[calc(100%-24px)] overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
        style={{ color: 'var(--lu-text-primary)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold tracking-[-0.015em]">Settings</h2>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--lu-text-secondary)' }}>
              Theme, radar range, units &amp; schedule API
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-9 w-9 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--lu-hover-bg)] cursor-pointer"
            style={{ color: 'var(--lu-text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Appearance Theme */}
        <div className="space-y-2">
          <div
            className="text-[11px] uppercase tracking-[0.08em] font-semibold"
            style={{ color: 'var(--lu-text-muted)' }}
          >
            Appearance
          </div>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map(({ value, label, sub, icon: Icon }) => {
              const active = settings.theme === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => onChange({ ...settings, theme: value })}
                  className="py-2.5 px-2.5 rounded-2xl text-left transition cursor-pointer flex flex-col gap-1"
                  style={
                    active
                      ? {
                          background: 'var(--lu-selected-soft)',
                          border: '1px solid var(--lu-selected)',
                          color: 'var(--lu-text-primary)',
                        }
                      : {
                          background: 'var(--lu-pill-bg)',
                          border: '1px solid var(--lu-border-subtle)',
                          color: 'var(--lu-text-secondary)',
                        }
                  }
                >
                  <Icon
                    className="w-4 h-4"
                    style={{ color: active ? 'var(--lu-selected)' : 'var(--lu-text-muted)' }}
                  />
                  <div className="text-[13px] font-semibold leading-tight">{label}</div>
                  <div className="text-[11px] opacity-80 leading-tight">{sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Radar Radius */}
        <div className="space-y-2">
          <div
            className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] font-semibold"
            style={{ color: 'var(--lu-text-muted)' }}
          >
            <Radar className="w-3.5 h-3.5" />
            <span>Scan Radius</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {RADIUS_OPTIONS.map((r) => {
              const active = settings.radiusNm === r;
              const label =
                settings.units === 'metric' ? `${Math.round(r * 1.852)} km` : `${r} nm`;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChange({ ...settings, radiusNm: r })}
                  className="py-2.5 rounded-xl text-[13px] font-semibold tabular-nums transition cursor-pointer"
                  style={
                    active
                      ? {
                          background: 'var(--lu-selected-soft)',
                          border: '1px solid var(--lu-selected)',
                          color: 'var(--lu-selected)',
                        }
                      : {
                          background: 'var(--lu-pill-bg)',
                          border: '1px solid var(--lu-border-subtle)',
                          color: 'var(--lu-text-secondary)',
                        }
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Units */}
        <div className="space-y-2">
          <div
            className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] font-semibold"
            style={{ color: 'var(--lu-text-muted)' }}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Display Units</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...settings, units: 'aviation' })}
              className="py-2.5 px-3.5 rounded-2xl text-left transition cursor-pointer"
              style={
                settings.units === 'aviation'
                  ? {
                      background: 'var(--lu-selected-soft)',
                      border: '1px solid var(--lu-selected)',
                      color: 'var(--lu-text-primary)',
                    }
                  : {
                      background: 'var(--lu-pill-bg)',
                      border: '1px solid var(--lu-border-subtle)',
                      color: 'var(--lu-text-secondary)',
                    }
              }
            >
              <div className="text-[13px] font-semibold">Aviation</div>
              <div className="text-[11px] opacity-80 tabular-nums mt-0.5">ft · kt · nm · ft/min</div>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...settings, units: 'metric' })}
              className="py-2.5 px-3.5 rounded-2xl text-left transition cursor-pointer"
              style={
                settings.units === 'metric'
                  ? {
                      background: 'var(--lu-selected-soft)',
                      border: '1px solid var(--lu-selected)',
                      color: 'var(--lu-text-primary)',
                    }
                  : {
                      background: 'var(--lu-pill-bg)',
                      border: '1px solid var(--lu-border-subtle)',
                      color: 'var(--lu-text-secondary)',
                    }
              }
            >
              <div className="text-[13px] font-semibold">Metric</div>
              <div className="text-[11px] opacity-80 tabular-nums mt-0.5">m · km/h · km · m/s</div>
            </button>
          </div>
        </div>

        {/* Optional AirLabs Key */}
        <div
          className="space-y-2 pt-4"
          style={{ borderTop: '1px solid var(--lu-divider)' }}
        >
          <div
            className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] font-semibold"
            style={{ color: 'var(--lu-text-muted)' }}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              AirLabs API Key <span className="normal-case font-normal">(optional)</span>
            </span>
          </div>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={settings.airlabsApiKey}
              onChange={(e) => onChange({ ...settings, airlabsApiKey: e.target.value })}
              placeholder="Paste free AirLabs key for gates & schedules"
              className="w-full h-10 pl-3.5 pr-10 rounded-xl text-[16px] sm:text-[13px] tabular-nums focus:outline-none placeholder:text-[var(--lu-text-muted)]"
              style={{
                background: 'var(--lu-pill-bg)',
                border: '1px solid var(--lu-border-subtle)',
                color: 'var(--lu-text-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--lu-text-secondary)' }}
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[12px] leading-relaxed" style={{ color: 'var(--lu-text-secondary)' }}>
            Live radar works free with no key using ADS-B. Adding a free AirLabs key unlocks scheduled times, terminals, gates, delays, and commercial boarding-pass flight numbers for alphanumeric European ATC callsigns.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl text-[14px] font-semibold transition cursor-pointer"
          style={{
            background: 'var(--lu-selected)',
            color: '#FFFFFF',
          }}
        >
          Done
        </button>
      </div>
    </div>
  );
}
