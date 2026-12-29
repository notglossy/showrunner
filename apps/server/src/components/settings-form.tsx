'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';

import type { UpdateSettingsRequest } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';
import type { KioskDataPayload } from '@/lib/providers/payload';
import {
  buildSettingsPatch,
  createSettingsDraft,
  editSettingsDraft,
  isValidTimeZone,
  rebaseSettingsDraft,
  resetSettingsField,
  TIMEZONE_ERROR_MESSAGE,
  type SettingsDraft,
  type SettingsFormValues,
} from '@/lib/settings/form';
import type { GeocodeResult } from '@/lib/settings/geocode';
import type { KioskSettings, SettingsOverrides } from '@/lib/settings/service';

import { useDraftNavigationGuard } from './draft-navigation';
import { SaveBar } from './save-bar';
import { settingsFeedback, type SettingsNotice } from './settings-feedback';
import { getSettingsOverrideStatus } from './settings-override-status';
import { Button, Card, Field, inputBase, inputClass } from './ui';

export function SettingsForm({
  effective,
  defaults,
  overrides,
}: {
  effective: KioskSettings;
  defaults: KioskSettings;
  overrides: SettingsOverrides;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => createSettingsDraft(effective));
  const [saved, setSaved] = useState(() => effective);
  const [savedOverrides, setSavedOverrides] = useState(() => overrides);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SettingsNotice | null>(null);
  const [pending, setPending] = useState(false);
  const [check, setCheck] = useState<string | null>(null);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const timezoneInputRef = useRef<HTMLInputElement>(null);
  const timezones = useMemo(() => Intl.supportedValuesOf('timeZone'), []);
  const patchBody = useMemo(
    () => buildSettingsPatch(draft, saved, defaults),
    [draft, saved, defaults],
  );
  const dirty = Object.keys(patchBody).length > 0;
  useDraftNavigationGuard(dirty);
  const form = draft.form;

  const set = (patch: Partial<SettingsFormValues>) => {
    setDraft((d) => editSettingsDraft(d, patch));
    if ('timezone' in patch) setTimezoneError(null);
    setNotice(null);
  };

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const { results } = await api<{ results: GeocodeResult[] }>(
        `/api/settings/geocode?${new URLSearchParams({ q: query })}`,
      );
      setResults(results);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    }
  }

  function pick(result: GeocodeResult) {
    set({
      weatherLatitude: String(result.latitude),
      weatherLongitude: String(result.longitude),
      weatherLocationName: result.label,
      ...(result.timezone ? { timezone: result.timezone } : {}),
    });
    setResults(null);
    setNotice({
      kind: 'info',
      message: `Filled in ${result.label}${result.timezone ? ` (timezone ${result.timezone})` : ''}. Save changes to apply.`,
    });
  }

  async function patch(
    body: UpdateSettingsRequest,
    submittedDraft: SettingsDraft,
    message: string,
  ) {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const next = await api<{ effective: KioskSettings; overrides: SettingsOverrides }>(
        '/api/settings',
        {
          method: 'PATCH',
          body,
        },
      );
      setDraft((current) => rebaseSettingsDraft(current, submittedDraft, next.effective));
      setSaved(next.effective);
      setSavedOverrides(next.overrides);
      setTimezoneError(null);
      setNotice({ kind: 'saved', message });
      router.refresh();
    } catch (err) {
      // Keep the draft and staged resets so the owner can fix or retry a failed save.
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !dirty) return;
    if (typeof patchBody.timezone === 'string' && !isValidTimeZone(patchBody.timezone)) {
      setTimezoneError(TIMEZONE_ERROR_MESSAGE);
      timezoneInputRef.current?.focus();
      return;
    }
    setTimezoneError(null);
    void patch(patchBody, draft, 'Connected displays are refreshing their data.');
  }

  async function checkWeather() {
    setCheck('Checking…');
    try {
      const data = await api<KioskDataPayload>('/api/preview/data');
      const w = data.weather;
      setCheck(
        w.available && w.current
          ? `${w.location.name ?? `${w.location.latitude}, ${w.location.longitude}`}: ${w.current.temperature}${w.units.temperature}, ${w.current.condition}. Local time ${new Date(data.time.epochMs).toLocaleTimeString('en-US', { timeZone: data.time.timezone, hour: 'numeric', minute: '2-digit' })} (${data.time.timezone}).`
          : `Weather unavailable: ${w.error ?? 'unknown error'}`,
      );
    } catch (err) {
      setCheck(err instanceof ApiClientError ? err.detail : String(err));
    }
  }

  const resetField = (key: keyof KioskSettings, label: string) => {
    setDraft((d) => resetSettingsField(d, defaults, key));
    if (key === 'timezone') setTimezoneError(null);
    setError(null);
    setNotice({
      kind: 'info',
      message: `${label} set to the default (${String(defaults[key] ?? 'unset')}) in draft. Click Save changes to apply.`,
    });
  };

  // Rendered outside Field so the button never sits inside Field's wrapping <label>.
  const defaultHint = (key: keyof KioskSettings, label: string) => {
    const status = getSettingsOverrideStatus(key, savedOverrides, draft.resetKeys);
    const defaultValue = String(defaults[key] ?? 'unset');
    if (status === 'default') {
      return <span className="text-xs text-subtle">Default: {defaultValue}</span>;
    }
    if (status === 'staged-reset') {
      return (
        <span className="text-xs font-medium text-ink">
          Unsaved reset: will use default ({defaultValue}) on save
        </span>
      );
    }
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="font-medium text-ink">Saved override</span>
        <button
          type="button"
          className="text-subtle underline underline-offset-2"
          onClick={() => resetField(key, label)}
        >
          Reset to default ({defaultValue})
        </button>
      </span>
    );
  };

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-3">
      <form onSubmit={save} className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <Card title="Weather location" className="min-w-0">
          <div className="flex flex-col gap-4">
            <p className="text-sm text-subtle">
              Fields inherit the server defaults until you save an override.
            </p>
            <div className="flex flex-col gap-2">
              <label htmlFor="place-search" className="ui-label text-ink">
                Place search
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="place-search"
                  className={`${inputBase} w-full min-w-0 sm:flex-1`}
                  placeholder="Search for a place"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Button
                  className="self-start sm:self-auto"
                  onClick={(e) => void search(e)}
                  disabled={query.trim().length < 2}
                >
                  Search
                </Button>
              </div>
              {results && (
                <ul className="divide-y divide-divider rounded border border-divider text-sm">
                  {results.length === 0 && <li className="p-2 text-subtle">No matches.</li>}
                  {results.map((r) => (
                    <li key={`${r.latitude},${r.longitude}`}>
                      <button
                        type="button"
                        onClick={() => pick(r)}
                        className="flex w-full flex-wrap justify-between gap-3 p-2 text-left hover:bg-well"
                      >
                        <span>{r.label}</span>
                        <span className="text-xs text-subtle">
                          {r.latitude}, {r.longitude}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <Field label="Latitude">
                  <input
                    className={inputClass}
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    value={form.weatherLatitude}
                    onChange={(e) => set({ weatherLatitude: e.target.value })}
                    aria-describedby="weather-latitude-hint"
                    required
                  />
                </Field>
                <div id="weather-latitude-hint">{defaultHint('weatherLatitude', 'Latitude')}</div>
              </div>
              <div className="flex flex-col gap-2">
                <Field label="Longitude">
                  <input
                    className={inputClass}
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    value={form.weatherLongitude}
                    onChange={(e) => set({ weatherLongitude: e.target.value })}
                    aria-describedby="weather-longitude-hint"
                    required
                  />
                </Field>
                <div id="weather-longitude-hint">
                  {defaultHint('weatherLongitude', 'Longitude')}
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Field label="Location name">
                  <input
                    className={inputClass}
                    value={form.weatherLocationName}
                    maxLength={100}
                    onChange={(e) => set({ weatherLocationName: e.target.value })}
                    aria-describedby="weather-location-name-hint"
                  />
                </Field>
                <div id="weather-location-name-hint" className="flex flex-col gap-1">
                  <p className="text-xs text-subtle">A friendly place name shown on screens.</p>
                  {defaultHint('weatherLocationName', 'Location name')}
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card title="Units and time" className="min-w-0">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <Field label="Units">
                <select
                  className={inputClass}
                  value={form.weatherUnits}
                  onChange={(e) =>
                    set({ weatherUnits: e.target.value as SettingsFormValues['weatherUnits'] })
                  }
                  aria-describedby="weather-units-hint"
                >
                  <option value="imperial">Imperial (°F, mph, in)</option>
                  <option value="metric">Metric (°C, km/h, mm)</option>
                </select>
              </Field>
              <div id="weather-units-hint">{defaultHint('weatherUnits', 'Units')}</div>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Field label="Timezone">
                <input
                  ref={timezoneInputRef}
                  className={inputClass}
                  list="timezones"
                  value={form.timezone}
                  onChange={(e) => set({ timezone: e.target.value })}
                  aria-describedby={
                    timezoneError ? 'timezone-hint timezone-error' : 'timezone-hint'
                  }
                  aria-invalid={timezoneError ? true : undefined}
                />
                <datalist id="timezones">
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </datalist>
              </Field>
              {timezoneError && (
                <p id="timezone-error" role="alert" className="text-xs text-danger">
                  {timezoneError}
                </p>
              )}
              <div id="timezone-hint">{defaultHint('timezone', 'Timezone')}</div>
            </div>
          </div>
        </Card>

        <SaveBar
          dirty={dirty}
          pending={pending}
          error={error}
          {...settingsFeedback(notice, dirty, error)}
        >
          <Button type="submit" variant="primary" disabled={!dirty || pending}>
            Save changes
          </Button>
        </SaveBar>
      </form>

      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Check">
          <p className="mb-3 text-sm text-subtle">
            Fetch current weather and time with the saved settings.
          </p>
          <Button onClick={() => void checkWeather()}>Check weather now</Button>
          {check && <p className="mt-3 text-sm text-ink">{check}</p>}
          <p className="mt-3 text-xs text-subtle">
            Weather data by{' '}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-ink"
            >
              Open-Meteo.com
            </a>
            , licensed under{' '}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-ink"
            >
              CC BY 4.0
            </a>
            .
          </p>
        </Card>
        <Card title="About these settings">
          <p className="text-sm text-subtle">
            Weather is cached for 10 minutes; saving clears the cache and tells every connected
            display to refresh.
          </p>
          <details className="mt-4 rounded border border-divider px-3 py-2 text-sm disclosure-feedback">
            <summary className="cursor-pointer font-medium text-ink">Configuration details</summary>
            <div className="mt-3 flex flex-col gap-3 text-xs text-subtle">
              <p>
                Latitude, longitude, units and timezone defaults come from <code>WEATHER_LAT</code>,{' '}
                <code>WEATHER_LON</code>, <code>WEATHER_UNITS</code> and <code>KIOSK_TIMEZONE</code>
                . Location name defaults to unset.
              </p>
              <p>
                Screens expose the location name as <code>weather.location.name</code>.
              </p>
            </div>
          </details>
        </Card>
      </div>
    </div>
  );
}
