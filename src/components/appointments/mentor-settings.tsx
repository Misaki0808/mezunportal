'use client';
import { useHydrated } from '@/hooks/use-hydrated';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import {
  SESSION_MINUTES,
  AVAILABILITY_RULES_MAX,
  saveAvailabilitySchema,
  saveMentorSettingsSchema,
  type MentorSettingsView,
  type SaveAvailabilityInput,
  type SaveMentorSettingsInput,
  type SetMentorActiveInput,
  type SetPauseInput,
} from '@/contracts/appointment';
import { MEETING_MODES } from '@/contracts/mentor-directory';
import type { ActionFailure, ActionResult } from '@/contracts/result';
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  Input,
  PageHeader,
  RadioGroup,
  Switch,
  Textarea,
  ActionBar,
  cn,
} from '@/components/ui';
import type { ErrorCode } from '@/lib/errors';
import { userTextLength } from '@/lib/user-text';

import { minutesToTime, timeToMinutes } from './time';

type Result = Promise<ActionResult<unknown>>;
export type MentorSettingsActions = {
  saveSettings: (input: SaveMentorSettingsInput) => Result;
  saveAvailability: (input: SaveAvailabilityInput) => Promise<ActionResult<MentorSettingsView>>;
  setPause: (input: SetPauseInput) => Result;
  /** Öğrenci mentorun "Mentorluğu bırak" / "Mentorluğa dön" tercihi (kart 572). */
  setActive: (input: SetMentorActiveInput) => Result;
};

type Section = 'active' | 'general' | 'pause' | 'weekly';
type SaveOutcome = { section: Section; failed: boolean; text: string };
/** Kaydırınca ileti sabit eylem çubuğunun ve alt gezinmenin altında kalmasın: pay, çubuğun konumuyla aynı formüldür. */
const CLEAR_BARS =
  'scroll-mb-[calc(var(--action-bar-h,0px)+max(calc(4.5rem+env(safe-area-inset-bottom)),var(--bottom-nav-height,0px))+0.5rem)] lg:scroll-mb-4';

type Range = { start: string; end: string; mode: '' | 'ONLINE' | 'IN_PERSON' };
type Day = { on: boolean; ranges: Range[] };
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Tek dokunuşla eklenen yaygın haftalık saatler (kart 628). Yalnız formu doldurur; kayıt "Kaydet" ile olur. */
const QUICK_HOURS = [
  { key: 'weekdayEvening', weekdays: [1, 2, 3, 4, 5], start: '18:00', end: '20:00' },
  { key: 'weekdayNoon', weekdays: [1, 2, 3, 4, 5], start: '12:00', end: '13:30' },
  { key: 'saturdayMorning', weekdays: [6], start: '10:00', end: '13:00' },
] as const;

const overlaps = (range: Range, start: string, end: string) => {
  const from = timeToMinutes(range.start);
  const to = timeToMinutes(range.end);
  if (from === null || to === null) return false;
  return from < timeToMinutes(end)! && timeToMinutes(start)! < (to === 0 ? 1440 : to);
};

function daysFromRules(view: MentorSettingsView): Record<number, Day> {
  const days = Object.fromEntries(
    WEEKDAYS.map((weekday) => [weekday, { on: false, ranges: [] as Range[] }]),
  ) as Record<number, Day>;
  for (const rule of [...view.rules].sort(
    (a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute,
  )) {
    days[rule.weekday]!.on = true;
    days[rule.weekday]!.ranges.push({
      start: minutesToTime(rule.startMinute),
      end: rule.endMinute === 1440 ? '00:00' : minutesToTime(rule.endMinute),
      mode: rule.mode ?? '',
    });
  }
  return days;
}

/** Bitiş günü sonu (İstanbul): seçilen tarihin 23:59'u. */
const pauseDate = (value: string) => new Date(`${value}T23:59:00+03:00`);
const dateInput = (value: Date | null) => (value ? new Date(value).toISOString().slice(0, 10) : '');

/**
 * Kaydetme sonucu, dokunulan düğmenin yanında (kart 660). Canlı bölge hep bağlıdır: metin sonradan yazılınca bir kez
 * duyurulur. `reveal`, iletiyi alt çubuk ya da alt gezinme örtüyorsa gerektiği kadar kaydırır; çubuğun içindeki ileti zaten
 * ekrandadır.
 */
function SaveResult({
  outcome,
  reveal = true,
  className,
}: {
  outcome: SaveOutcome | undefined;
  reveal?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (outcome && reveal) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [outcome, reveal]);
  const success = outcome && !outcome.failed;
  return (
    <>
      <p
        ref={success ? ref : undefined}
        role="status"
        className={
          success
            ? cn(
                'rounded-control bg-success-soft p-3 text-base text-on-success-soft',
                CLEAR_BARS,
                className,
              )
            : 'sr-only'
        }
      >
        {success ? outcome.text : null}
      </p>
      {outcome?.failed && (
        <p ref={ref} role="alert" className={cn('text-base text-danger', CLEAR_BARS, className)}>
          {outcome.text}
        </p>
      )}
    </>
  );
}

/**
 * Mentor ayarları. Mobilde haftalık müsaitlik GÜN LİSTESİdir: her gün bir anahtar + saat aralıkları (tablo/ızgara yok).
 * Üç bölüm ayrı kaydedilir (genel, müsait değilim, haftalık); doğrulama sözleşme şemalarıyla yapılır, sunucu yeniden denetler.
 */
export function MentorSettings({
  initial,
  actions,
}: {
  initial: MentorSettingsView;
  actions: MentorSettingsActions;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('appointments.settings');
  const modesT = useTranslations('appointments.modes');
  const weekdays = useTranslations('appointments.weekdays');
  const errors = useTranslations('errors.codes');
  const settings = initial.settings;
  const [capacity, setCapacity] = useState(String(settings?.monthlyCapacity ?? 4));
  const capacityField = useRef<HTMLInputElement>(null);
  const modesField = useRef<HTMLInputElement>(null);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const pauseField = useRef<HTMLInputElement>(null);
  const weeklyFields = useRef<Record<string, HTMLInputElement | null>>({});
  const modesErrorId = useId();
  const [session, setSession] = useState(String(settings?.sessionMinutes ?? 30));
  const [modes, setModes] = useState<string[]>(settings?.meetingModes ?? ['ONLINE']);
  const [inPersonNote, setInPersonNote] = useState(settings?.inPersonNote ?? '');
  const [isActive, setIsActive] = useState(settings?.isActive ?? true);
  const [companyRankingVisible, setCompanyRankingVisible] = useState(
    settings?.companyRankingVisible ?? true,
  );
  // Sunucuda olduğunu bildiğimiz son değer: kutu bundan farklıysa kullanıcının henüz kaydetmediği bir seçimi vardır.
  const storedRanking = useRef(settings?.companyRankingVisible ?? true);
  const [paused, setPaused] = useState(Boolean(settings?.pausedUntil));
  const [pausedUntil, setPausedUntil] = useState(dateInput(settings?.pausedUntil ?? null));
  const [days, setDays] = useState(() => daysFromRules(initial));
  // Kaydedilmiş müsaitlik kuralı sayısı (öğrenci mentorun listelenme ipucu için): haftalık kayıt başarılı olunca güncellenir.
  const [savedRules, setSavedRules] = useState(initial.rules.length);
  // Ayar satırı yoksa mentor dizinde görünmez; ilk kayıt satırı kurar ve bunu kaydetmeden önce söyleriz.
  const [hasProfile, setHasProfile] = useState(settings !== null);
  const [quickNotice, setQuickNotice] = useState<'added' | 'already'>();
  const quickStatus = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (quickNotice) quickStatus.current?.scrollIntoView?.({ block: 'nearest' });
  }, [quickNotice]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<SaveOutcome>();
  // Bölüm başına taslak sürümü: yanıt geldiğinde gönderilen sürüm ekrandakinden farklıysa başarı iletisi yazılmaz.
  const drafts = useRef<Record<Section, number>>({ active: 0, general: 0, pause: 0, weekly: 0 });
  const waitingId = useId();
  const [pending, setPending] = useState<Section>();
  const locked = useRef(false);

  // Yeni bir kaydetme denemesi (doğrulama hatası dahil) ya da herhangi bir alanın değişmesi önceki "Kaydedildi."/hata iletisini
  // siler: bayat başarı iletisi sonraki hatanın ya da kaydedilmemiş bir değişikliğin yanında kalmaz.
  function clearResult() {
    setOutcome(undefined);
    setQuickNotice(undefined);
  }
  function edited(section: Section) {
    drafts.current[section] += 1;
    setOutcome(undefined);
  }
  const outcomeFor = (section: Section) => (outcome?.section === section ? outcome : undefined);

  async function run(
    section: Section,
    action: () => Result,
    onFailure?: (failure: ActionFailure) => boolean,
    successNotice?: string,
  ): Promise<boolean> {
    if (locked.current) return false;
    locked.current = true;
    setPending(section);
    setOutcome(undefined);
    const fail = (code: ErrorCode) => setOutcome({ section, failed: true, text: errors(code) });
    const sent = drafts.current[section];
    let ok = false;
    try {
      const result = await action();
      ok = result.ok;
      if (result.ok) {
        if (drafts.current[section] === sent)
          setOutcome({ section, failed: false, text: successNotice ?? t('saved') });
      } else if (section === 'general' && result.fieldErrors?.monthlyCapacity) {
        setFieldErrors({ capacity: t('errors.capacity') });
        capacityField.current?.focus();
      } else if (section === 'general' && result.fieldErrors?.meetingModes) {
        setFieldErrors({ modes: t('errors.modes') });
        modesField.current?.focus();
      } else if (section === 'general' && result.fieldErrors?.inPersonNote) {
        setFieldErrors({ note: t('errors.note') });
        noteField.current?.focus();
      } else if (!onFailure?.(result)) fail(result.errorCode);
    } catch {
      fail('SERVER_UNEXPECTED');
    } finally {
      locked.current = false;
      setPending(undefined);
    }
    return ok;
  }

  /** Öğrenci mentor bırak/dön: yalnız `isActive` değişir; sonuç gelince ekran durumu güncellenir. */
  async function toggleStudentActive(next: boolean) {
    clearResult();
    const ok = await run(
      'active',
      () => actions.setActive({ isActive: next }),
      undefined,
      t(next ? 'student.resumeDone' : 'student.leftDone'),
    );
    if (ok) {
      setIsActive(next);
      setHasProfile(true);
    }
  }

  function addQuickHours(preset: (typeof QUICK_HOURS)[number]) {
    clearResult();
    setFieldErrors({});
    const next = { ...days };
    let total = ruleCount;
    let added = false;
    for (const weekday of preset.weekdays) {
      const day = days[weekday]!;
      // Kapalı günün eski aralıkları geri gelmez: kullanıcı o günü kapatmıştı.
      const ranges = day.on ? day.ranges : [];
      if (
        total >= AVAILABILITY_RULES_MAX ||
        ranges.some((range) => overlaps(range, preset.start, preset.end))
      )
        continue;
      next[weekday] = {
        on: true,
        ranges: [...ranges, { start: preset.start, end: preset.end, mode: '' }],
      };
      total += 1;
      added = true;
    }
    setDays(next);
    if (added) edited('weekly');
    setQuickNotice(added ? 'added' : 'already');
  }

  if (!initial.eligible) {
    return (
      <div className="w-full max-w-2xl">
        <EmptyState title={t('notEligibleTitle')} description={t('notEligibleDescription')} />
      </div>
    );
  }

  function saveGeneral() {
    clearResult();
    const input = {
      monthlyCapacity: /^\d+$/.test(capacity.trim()) ? Number(capacity) : Number.NaN,
      sessionMinutes: Number(session),
      meetingModes: modes,
      inPersonNote: modes.includes('IN_PERSON') && inPersonNote.trim() ? inPersonNote.trim() : null,
      isActive,
      companyRankingVisible,
    };
    const parsed = saveMentorSettingsSchema.safeParse(input);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'monthlyCapacity') found.capacity = t('errors.capacity');
        else if (key === 'meetingModes') found.modes = t('errors.modes');
        else if (key === 'inPersonNote')
          found.note =
            userTextLength(inPersonNote) > 300 ? t('errors.noteTooLong') : t('errors.note');
      }
      setFieldErrors(found);
      if (found.capacity) capacityField.current?.focus();
      else if (found.modes) modesField.current?.focus();
      else if (found.note) noteField.current?.focus();
      return;
    }
    setFieldErrors({});
    void run('general', async () => {
      const result = await actions.saveSettings(input as SaveMentorSettingsInput);
      if (result.ok) {
        setHasProfile(true);
        storedRanking.current = companyRankingVisible;
      }
      return result;
    });
  }

  function savePause() {
    clearResult();
    if (paused && (!pausedUntil || Number.isNaN(pauseDate(pausedUntil).getTime()))) {
      setFieldErrors({ pause: t('errors.pauseDate') });
      pauseField.current?.focus();
      return;
    }
    setFieldErrors({});
    void run('pause', () =>
      actions.setPause({ pausedUntil: paused ? pauseDate(pausedUntil) : null }),
    );
  }

  function saveWeekly() {
    clearResult();
    const found: Record<string, string> = {};
    const rules: SaveAvailabilityInput['rules'] = [];
    const ruleKeys: string[] = [];
    for (const weekday of WEEKDAYS) {
      const day = days[weekday]!;
      if (!day.on) continue;
      const sorted: { start: number; end: number; index: number }[] = [];
      day.ranges.forEach((range, index) => {
        const start = timeToMinutes(range.start);
        const rawEnd = timeToMinutes(range.end);
        const end = rawEnd === 0 ? 1440 : rawEnd;
        const key = `d${weekday}r${index}`;
        if (start === null || start % 5 !== 0) found[key] = t('errors.step');
        else if (end === null || end % 5 !== 0) found[`${key}.end`] = t('errors.step');
        else if (end <= start) found[`${key}.end`] = errors('APPOINTMENT_AVAILABILITY_END_ORDER');
        else {
          sorted.push({ start, end, index });
          ruleKeys.push(key);
          rules.push({
            weekday,
            startMinute: start,
            endMinute: end,
            mode: range.mode === '' ? null : range.mode,
          });
        }
      });
      sorted.sort((a, b) => a.start - b.start);
      const overlap = sorted.find(
        (range, index) => index > 0 && range.start < sorted[index - 1]!.end,
      );
      if (overlap) found[`d${weekday}r${overlap.index}`] = t('errors.overlap');
    }
    if (Object.keys(found).length === 0 && !saveAvailabilitySchema.safeParse({ rules }).success)
      found.weekly = t('errors.overlap');
    setFieldErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      const field = /^d\d+$/.test(first) ? `${first}r0` : first;
      weeklyFields.current[field]?.focus();
      return;
    }
    void run(
      'weekly',
      async () => {
        const result = await actions.saveAvailability({ rules });
        if (result.ok) {
          setSavedRules(rules.length);
          const saved = result.data.settings;
          if (saved) {
            setHasProfile(true);
            // Kutu sunucudaki tercihi gösterir (yeni satırda kapalı, başka sekmede açılmışsa açık); yoksa sonraki genel kayıt onu
            // kullanıcı görmeden değiştirirdi. Kaydedilmemiş elle seçime dokunulmaz.
            const before = storedRanking.current;
            const stored = saved.companyRankingVisible ?? before;
            storedRanking.current = stored;
            setCompanyRankingVisible((shown) => (shown === before ? stored : shown));
          }
        }
        return result;
      },
      (failure) => {
        for (const [field, code] of Object.entries(failure.fieldErrors ?? {})) {
          const match = /^rules\.(\d+)\.endMinute$/.exec(field);
          if (!match || code !== 'APPOINTMENT_AVAILABILITY_END_ORDER') continue;
          const key = ruleKeys[Number(match[1])];
          if (!key) continue;
          const endKey = `${key}.end`;
          setFieldErrors({ [endKey]: errors(code) });
          weeklyFields.current[endKey]?.focus();
          return true;
        }
        return false;
      },
    );
  }

  const updateDay = (weekday: number, patch: Partial<Day>) => {
    // Aralık ekleme/silme düğmeleri `change` olayı üretmez; taslak burada da değişmiş sayılır.
    edited('weekly');
    setDays((current) => ({ ...current, [weekday]: { ...current[weekday]!, ...patch } }));
  };
  const updateRange = (weekday: number, index: number, patch: Partial<Range>) => {
    const key = `d${weekday}r${index}`;
    setFieldErrors((current) => {
      const next = { ...current };
      if ('start' in patch) {
        delete next[key];
        if (index === 0) delete next[`d${weekday}`];
      }
      if ('end' in patch) delete next[`${key}.end`];
      return next;
    });
    updateDay(weekday, {
      ranges: days[weekday]!.ranges.map((range, at) =>
        at === index ? { ...range, ...patch } : range,
      ),
    });
  };
  const ruleCount = WEEKDAYS.reduce(
    (sum, weekday) => sum + (days[weekday]!.on ? days[weekday]!.ranges.length : 0),
    0,
  );
  const firstSave = !hasProfile && ruleCount > 0;
  /** Başka bir kayıt sürerken düğme kapalıdır; açık görünseydi dokunuş sessizce düşerdi. */
  const waiting = (section: Section) =>
    pending && pending !== section
      ? ({ disabled: true, disabledReasonId: waitingId } as const)
      : {};

  return (
    <div
      data-hydrated={hydrated ? 'true' : undefined}
      className="[&_.text-sm]:text-base flex w-full max-w-2xl flex-col gap-8"
    >
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />
      {pending && (
        <p id={waitingId} className="sr-only">
          {t('waiting')}
        </p>
      )}

      {initial.studentMentor && (
        <section aria-labelledby="student-title">
          <Card className="flex flex-col gap-3">
            <h2 id="student-title" className="text-xl font-semibold text-fg">
              {t(isActive ? 'student.title' : 'student.leftTitle')}
            </h2>
            <p className="text-base text-fg-muted">
              {t(isActive ? 'student.description' : 'student.leftDescription')}
            </p>
            {isActive && savedRules === 0 && (
              <p className="text-base text-fg">{t('student.needAvailability')}</p>
            )}
            {initial.openAppointments > 0 && (
              <p className="text-base text-fg-muted">
                {t('student.openAppointments', { count: initial.openAppointments })}
              </p>
            )}
            <Button
              variant={isActive ? 'secondary' : 'primary'}
              size="lg"
              fullWidth
              loading={pending === 'active'}
              {...waiting('active')}
              onClick={() => void toggleStudentActive(!isActive)}
            >
              {t(isActive ? 'student.leave' : 'student.resume')}
            </Button>
            <SaveResult outcome={outcomeFor('active')} />
          </Card>
        </section>
      )}

      <section
        className="flex flex-col gap-4"
        aria-labelledby="general-title"
        onChange={() => edited('general')}
      >
        <h2 id="general-title" className="text-xl font-semibold text-fg">
          {t('general')}
        </h2>
        <Field label={t('capacity')} hint={t('capacityHint')} error={fieldErrors.capacity} required>
          {(control) => (
            <Input
              {...control}
              ref={capacityField}
              inputMode="numeric"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
            />
          )}
        </Field>
        <RadioGroup
          legend={t('session')}
          name="session"
          value={session}
          onValueChange={setSession}
          options={SESSION_MINUTES.map((minutes) => ({
            value: String(minutes),
            label: t('sessionOption', { minutes }),
          }))}
        />
        <fieldset className="flex flex-col">
          <legend className="mb-1 font-medium text-fg">{t('modes')}</legend>
          {MEETING_MODES.map((mode) => (
            <Checkbox
              key={mode}
              ref={mode === MEETING_MODES[0] ? modesField : undefined}
              label={modesT(mode)}
              aria-invalid={fieldErrors.modes ? true : undefined}
              aria-describedby={fieldErrors.modes ? modesErrorId : undefined}
              checked={modes.includes(mode)}
              onChange={(event) =>
                setModes((current) =>
                  event.target.checked
                    ? [...current, mode]
                    : current.filter((item) => item !== mode),
                )
              }
            />
          ))}
          {fieldErrors.modes && (
            <p id={modesErrorId} role="alert" className="text-base text-danger">
              {fieldErrors.modes}
            </p>
          )}
        </fieldset>
        {modes.includes('IN_PERSON') && (
          <Field
            label={t('inPersonNote')}
            hint={t('inPersonNoteHint')}
            error={fieldErrors.note}
            required
          >
            {(control) => (
              <Textarea
                {...control}
                ref={noteField}
                rows={3}
                value={inPersonNote}
                onChange={(event) => setInPersonNote(event.target.value)}
              />
            )}
          </Field>
        )}
        {!initial.studentMentor && (
          <Switch
            label={t('active')}
            description={t('activeHint')}
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
        )}
        <Switch
          label={t('companyRankingVisible')}
          description={t('companyRankingVisibleHint')}
          checked={companyRankingVisible}
          onChange={(event) => setCompanyRankingVisible(event.target.checked)}
        />
        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={pending === 'general'}
          {...waiting('general')}
          onClick={saveGeneral}
        >
          {t('saveGeneral')}
        </Button>
        <SaveResult outcome={outcomeFor('general')} />
      </section>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="pause-title"
        onChange={() => edited('pause')}
      >
        <h2 id="pause-title" className="text-xl font-semibold text-fg">
          {t('pause')}
        </h2>
        <Switch
          label={t('pause')}
          description={t('pauseHint')}
          checked={paused}
          onChange={(event) => setPaused(event.target.checked)}
        />
        {paused && (
          <Field label={t('pauseUntil')} error={fieldErrors.pause} required>
            {(control) => (
              <Input
                {...control}
                ref={pauseField}
                type="date"
                value={pausedUntil}
                onChange={(event) => setPausedUntil(event.target.value)}
              />
            )}
          </Field>
        )}
        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={pending === 'pause'}
          {...waiting('pause')}
          onClick={savePause}
        >
          {t('pauseSave')}
        </Button>
        <SaveResult outcome={outcomeFor('pause')} />
      </section>

      <section
        id="haftalik"
        className="flex scroll-mt-20 flex-col gap-3"
        aria-labelledby="weekly-title"
        onChange={() => edited('weekly')}
      >
        <h2 id="weekly-title" className="text-xl font-semibold text-fg">
          {t('weekly')}
        </h2>
        <p className="text-base text-fg-muted">{t('weeklyHint')}</p>
        <div role="group" aria-label={t('quick.label')} className="flex flex-col gap-2">
          <p className="font-medium text-fg">{t('quick.label')}</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_HOURS.map((preset) => (
              <Button key={preset.key} variant="secondary" onClick={() => addQuickHours(preset)}>
                {t(`quick.${preset.key}`)}
              </Button>
            ))}
          </div>
          <p ref={quickStatus} role="status" className={cn('text-base text-fg-muted', CLEAR_BARS)}>
            {quickNotice ? t(`quick.${quickNotice}`) : ''}
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {WEEKDAYS.map((weekday) => {
            const day = days[weekday]!;
            const dayName = weekdays(String(weekday) as '1');
            return (
              <li key={weekday} className="rounded-card border border-border p-3">
                <Switch
                  label={dayName}
                  aria-label={t('dayOn', { day: dayName })}
                  checked={day.on}
                  onChange={(event) =>
                    updateDay(weekday, {
                      on: event.target.checked,
                      ranges:
                        event.target.checked && day.ranges.length === 0
                          ? [{ start: '09:00', end: '12:00', mode: '' }]
                          : day.ranges,
                    })
                  }
                />
                {day.on && (
                  <div className="mt-2 flex flex-col gap-3">
                    {day.ranges.map((range, index) => (
                      <div
                        key={index}
                        role="group"
                        aria-label={t('rangeGroup', { day: dayName, number: index + 1 })}
                        className="flex flex-col gap-2 rounded-control bg-surface p-3"
                      >
                        <div
                          className={
                            fieldErrors[`d${weekday}r${index}.end`]
                              ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
                              : 'grid grid-cols-2 gap-2'
                          }
                        >
                          <Field
                            label={t('from')}
                            error={
                              fieldErrors[`d${weekday}r${index}`] ??
                              (index === 0 ? fieldErrors[`d${weekday}`] : undefined)
                            }
                          >
                            {(control) => (
                              <Input
                                {...control}
                                ref={(element) => {
                                  weeklyFields.current[`d${weekday}r${index}`] = element;
                                }}
                                type="time"
                                step={300}
                                value={range.start}
                                onChange={(event) =>
                                  updateRange(weekday, index, { start: event.target.value })
                                }
                              />
                            )}
                          </Field>
                          <Field
                            label={t('to')}
                            hint={range.end === '00:00' ? t('midnightHint') : undefined}
                            error={fieldErrors[`d${weekday}r${index}.end`]}
                          >
                            {(control) => (
                              <Input
                                {...control}
                                ref={(element) => {
                                  weeklyFields.current[`d${weekday}r${index}.end`] = element;
                                }}
                                type="time"
                                step={300}
                                value={range.end}
                                onChange={(event) =>
                                  updateRange(weekday, index, { end: event.target.value })
                                }
                              />
                            )}
                          </Field>
                        </div>
                        {modes.length > 1 && (
                          <Field label={t('rangeMode')}>
                            {(control) => (
                              <select
                                {...{ ...control, invalid: undefined }}
                                value={range.mode}
                                onChange={(event) =>
                                  updateRange(weekday, index, {
                                    mode: event.target.value as Range['mode'],
                                  })
                                }
                                className="block min-h-11 w-full rounded-control border border-border-control bg-bg px-3 text-base text-fg"
                              >
                                <option value="">{t('rangeModeAny')}</option>
                                {MEETING_MODES.filter((mode) => modes.includes(mode)).map(
                                  (mode) => (
                                    <option key={mode} value={mode}>
                                      {modesT(mode)}
                                    </option>
                                  ),
                                )}
                              </select>
                            )}
                          </Field>
                        )}
                        <Button
                          variant="ghost"
                          aria-label={t('removeRangeFor', {
                            day: dayName,
                            start: range.start,
                            end: range.end,
                          })}
                          onClick={() =>
                            updateDay(weekday, {
                              ranges: day.ranges.filter((_, at) => at !== index),
                            })
                          }
                        >
                          {t('removeRange')}
                        </Button>
                      </div>
                    ))}
                    {ruleCount < AVAILABILITY_RULES_MAX && (
                      <Button
                        variant="secondary"
                        aria-label={t('addRangeFor', { day: dayName })}
                        onClick={() =>
                          updateDay(weekday, {
                            ranges: [...day.ranges, { start: '13:00', end: '17:00', mode: '' }],
                          })
                        }
                      >
                        {t('addRange')}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {fieldErrors.weekly && (
          <p role="alert" className="text-base text-danger">
            {fieldErrors.weekly}
          </p>
        )}
        <p className="text-base text-fg-muted">{t('summary', { count: ruleCount })}</p>
        <ActionBar className="bg-bg pt-2 pb-2">
          {/* Bu kayıt ayar satırını kuracaksa (satır yok + en az bir aralık) sonucu düğmenin hemen üstünde söylenir. */}
          {firstSave && (
            <p id="first-save-notice" className="mb-2 text-sm text-fg">
              {t('firstSave')}
            </p>
          )}
          {/* Telefonda düğme ekranın altına sabittir: sonuç da çubuğun içinde, düğmenin hemen üstünde görünür. */}
          <SaveResult outcome={outcomeFor('weekly')} reveal={false} className="mb-2" />
          <Button
            size="lg"
            fullWidth
            loading={pending === 'weekly'}
            {...waiting('weekly')}
            aria-describedby={firstSave ? 'first-save-notice' : undefined}
            onClick={saveWeekly}
          >
            {t('saveWeekly')}
          </Button>
        </ActionBar>
      </section>
    </div>
  );
}
