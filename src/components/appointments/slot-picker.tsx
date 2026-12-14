'use client';

import { useHydrated } from '@/hooks/use-hydrated';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import type { RequestAppointmentInput, SlotList } from '@/contracts/appointment';
import { APPOINTMENT_NOTE_MAX, requestAppointmentSchema } from '@/contracts/appointment';
import type { ActionResult } from '@/contracts/result';
import {
  Button,
  CalendarIcon,
  EmptyState,
  Field,
  PageHeader,
  Radio,
  Textarea,
  buttonClasses,
  useAction,
  ActionBar,
} from '@/components/ui';
import type { BookingPreset } from '@/lib/booking-link';
import type { ErrorCode } from '@/lib/errors';
import { withReturnPath } from '@/lib/return-path';
import { userTextLength } from '@/lib/user-text';

import { dayKey, dayLabel, groupSlotsByDay, shortDayLabel, timeLabel } from './time';

type Props = {
  list: SlotList;
  request: (input: RequestAppointmentInput) => Promise<ActionResult<unknown>>;
  /** Mentora yazılabiliyorsa mesajlaşma kipi (`getMessageTarget`); yazılamıyorsa `null`. */
  messageMode?: 'DIRECT' | 'REQUEST' | 'EXISTING' | null;
  /** Bağlantıdan gelen saat/biçim ipucu (`booking-link`). */
  preset?: BookingPreset;
};

/** Konu yongaları ayrı bir alan değildir: seçilen konu mentora giden notun ilk satırı olur. */
const TOPICS = ['cv', 'interview', 'internship', 'career'] as const;
type Mode = SlotList['slots'][number]['modes'][number];

const chip = (selected: boolean) =>
  'press-control rounded-control border text-base font-medium ' +
  (selected ? 'border-primary bg-primary text-on-primary' : 'border-border-control bg-bg text-fg');

/**
 * Ok tuşlarını yerel radyo grubu işler. Home/End tarayıcıda yoktur; Enter de formu göndermek yerine odaktaki seçeneği
 * seçer, çünkü istek yalnız "İsteği gönder" ile gitmeli.
 */
function radioKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['Home', 'End', 'Enter'].includes(event.key)) return;
  const radios = [...event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  const target =
    event.key === 'Home'
      ? radios[0]
      : event.key === 'End'
        ? radios.at(-1)
        : (event.target as HTMLInputElement);
  if (!target) return;
  event.preventDefault();
  target.focus();
  target.click();
}

/** Yonga görünümlü yerel radyo: tek Tab durağı tarayıcıdan gelir, dokunma hedefi yonganın tamamıdır. */
function RadioChip({
  name,
  value,
  checked,
  onSelect,
  accessibleName,
  className,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  accessibleName?: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <label
      className={`${chip(checked)} relative inline-flex cursor-pointer items-center justify-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${className}`}
    >
      <Radio
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        aria-label={accessibleName}
        className="absolute inset-0 mt-0! size-full! opacity-0"
      />
      {children}
    </label>
  );
}

/**
 * Randevu talebi tek ekrandadır: en yakın gün ve görüşme biçimi (ikisi de varsa çevrimiçi) önceden seçili gelir; kalan yol
 * saat → (isteğe bağlı konu/not) → gönder. Karttan gelindiyse kartta görülen saat de seçilidir ve yol tek "gönder"dir;
 * o saat listede yoksa hiçbir saat seçilmez, kısa bir satır bunu söyler. 390 px'te gün çipleri yatay kayar, dokunma
 * hedefleri ≥ 44 px, ana eylem altta yapışkan ve üstünde seçimin özeti. Talep yalnız sunucunun ürettiği slota yapılır;
 * ekran ipucu verir.
 */
export function SlotPicker({ list, request, messageMode = null, preset }: Props) {
  const t = useTranslations('appointments.request');
  const formText = useTranslations('formText');
  const modesT = useTranslations('appointments.modes');
  const errors = useTranslations('errors.codes');
  const stateActions = useTranslations('ui.errorState.actions');
  const dayName = useId();
  const timeName = useId();
  const modeName = useId();
  const router = useRouter();
  const hydrated = useHydrated();
  const [rejected, setRejected] = useState<{ source: SlotList['slots']; startsAt: string[] }>();
  const excluded = rejected?.source === list.slots ? rejected.startsAt : [];
  const slots = list.slots.filter(
    (item) => !excluded.includes(new Date(item.startsAt).toISOString()),
  );
  const groups = groupSlotsByDay(slots);
  // İpucu yalnız ilk açılışta okunur ve yalnız sunucunun listesindeki bir saatle eşleşirse seçim olur.
  const [initial] = useState(() => {
    const found = list.slots.find(
      (item) => new Date(item.startsAt).toISOString() === preset?.startsAt,
    );
    return found
      ? { day: dayKey(found.startsAt), startsAt: preset!.startsAt, missed: false }
      : { day: groups[0]?.key, startsAt: undefined, missed: Boolean(preset?.startsAt) };
  });
  const [dayKeySelected, setDayKey] = useState(initial.day);
  const [startsAt, setStartsAt] = useState(initial.startsAt);
  const [missed, setMissed] = useState(initial.missed);
  // Bağlantıdan gelen biçim yalnız ön seçili saate aittir: elle herhangi bir saat seçilince düşer (saat bulunamadıysa ilk
  // seçimde). Ön seçili saat o biçimi sunmuyorsa aşağıdaki varsayılan kural işler. Elle seçilen biçim saatler arasında kalır.
  const [picked, setPicked] = useState<{ mode?: Mode; fromLink?: boolean }>({
    mode: preset?.mode,
    fromLink: true,
  });
  const mode = picked.mode;
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Ön seçim ekran dışında kalmasın: gün şeridi yana, saat alt çubuğun üstüne (pay CSS'te) kaydırılır.
    if (!initial.startsAt) return;
    for (const input of formRef.current?.querySelectorAll('[data-preset-scroll] input:checked') ??
      [])
      input.closest('label')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [initial]);
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<ErrorCode>();
  const [needSlot, setNeedSlot] = useState(false);
  const slotErrorId = useId();
  const slotGroup = useRef<HTMLDivElement>(null);
  const action = useAction();
  const pending = action.busy;
  const [done, setDone] = useState(false);
  const doneRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const day = groups.find((group) => group.key === dayKeySelected) ?? groups[0];
  const slot = slots.find((item) => new Date(item.startsAt).toISOString() === startsAt);
  const modes = slot?.modes ?? [];
  const effectiveMode =
    mode && modes.includes(mode) ? mode : modes.includes('ONLINE') ? 'ONLINE' : modes[0];
  const topicLine = topic ? t('topicLine', { topic: t(`topics.${topic}`) }) : '';
  const noteMax = APPOINTMENT_NOTE_MAX - (topicLine ? userTextLength(topicLine) + 1 : 0);
  const message = [topicLine, note.trim()].filter(Boolean).join('\n');

  async function submit() {
    if (!slot || !effectiveMode) {
      setNeedSlot(true);
      slotGroup.current?.querySelector<HTMLElement>('input[type="radio"]')?.focus();
      return;
    }
    const input = {
      mentorId: list.mentor.userId,
      startsAt: new Date(slot.startsAt),
      mode: effectiveMode,
      ...(message ? { note: message } : {}),
    };
    const parsed = requestAppointmentSchema.safeParse(input);
    if (!parsed.success) {
      if (parsed.error.issues.some((issue) => issue.path[0] === 'note')) {
        setNoteError(formText('tooLong', { max: noteMax }));
        noteRef.current?.focus();
      } else setError('VALIDATION_INVALID');
      return;
    }
    setNoteError('');
    setError(undefined);
    setNeedSlot(false);
    await action.run(() => request(parsed.data), {
      success: t('sent'),
      onOk: () => setDone(true),
      onFailure: (failure) => {
        if (failure.fieldErrors?.note) {
          setNoteError(formText('tooLong', { max: noteMax }));
          noteRef.current?.focus();
          return;
        }
        setError(failure.errorCode);
        if (
          [
            'APPOINTMENT_SLOT_TAKEN',
            'APPOINTMENT_SLOT_INVALID',
            'APPOINTMENT_MENTEE_OVERLAP',
          ].includes(failure.errorCode)
        ) {
          setRejected((current) => ({
            source: list.slots,
            startsAt: [
              ...(current?.source === list.slots ? current.startsAt : []),
              new Date(slot.startsAt).toISOString(),
            ],
          }));
          setStartsAt(undefined);
          router.refresh();
        }
      },
    });
  }

  const header = (
    <PageHeader eyebrow={t('eyebrow')} title={t('title', { name: list.mentor.displayName })} />
  );
  const messageHref = `/mesajlar/yeni?kime=${encodeURIComponent(list.mentor.userId)}`;
  // Gönderimi engelleyen durumda kullanıcı formdan atılmaz; hatanın yanında gideceği yer verilir.
  const errorLink =
    error === 'APPOINTMENT_OPEN_REQUEST_EXISTS'
      ? { href: '/randevular', label: t('sentAction') }
      : error === 'APPOINTMENT_CAPACITY_FULL' || error === 'APPOINTMENT_MENTOR_UNAVAILABLE'
        ? { href: '/mentorlar', label: t('findMentor') }
        : error === 'CONSENT_REQUIRED'
          ? {
              // Onaydan sonra aynı forma dönülür.
              href: withReturnPath('/onay', `/randevu-al/${list.mentor.userId}`),
              label: stateActions('consent'),
            }
          : null;
  // Kataloğun kapasite metni onay veren mentora seslenir; burada isteyen kişiye mentorun kapasitesi anlatılır.
  const errorText =
    error && (error === 'APPOINTMENT_CAPACITY_FULL' ? t('capacityFull') : errors(error));

  if (done) {
    return (
      <div className="flex w-full max-w-lg flex-col gap-3 text-center">
        <h1
          ref={doneRef}
          tabIndex={-1}
          className="text-2xl font-semibold text-fg focus:outline-none"
        >
          {t('sent')}
        </h1>
        <p role="status" className="text-base text-fg-muted">
          {t('sentDescription')}
        </p>
        <Link className={buttonClasses({ size: 'lg', fullWidth: true })} href="/randevular">
          {t('sentAction')}
        </Link>
        {messageMode && (
          <Link
            className={buttonClasses({ size: 'lg', fullWidth: true, variant: 'secondary' })}
            href={messageHref}
          >
            {t('sendMessage')}
          </Link>
        )}
      </div>
    );
  }

  // Boş durum: sebep sıcak bir dille yazılır; tek eylem "Mentor bul" (başka mentora geçmek).
  if (list.unavailableReason || groups.length === 0) {
    return (
      <div className="w-full max-w-2xl">
        {header}
        {error && (
          <p role="alert" className="mt-4 text-base text-danger">
            {errorText}
          </p>
        )}
        {missed && (
          <p role="status" className="mt-4 text-base font-medium text-fg">
            {t('presetGoneEmpty')}
          </p>
        )}
        <EmptyState
          icon={<CalendarIcon width={32} height={32} strokeWidth={1.5} />}
          title={t('unavailableTitle')}
          description={
            list.unavailableReason ? t(`unavailable.${list.unavailableReason}`) : t('noSlots')
          }
          action={
            <div className="flex w-full max-w-xs flex-col gap-2">
              {messageMode && (
                <Link className={buttonClasses({ size: 'lg', fullWidth: true })} href={messageHref}>
                  {t(messageMode === 'REQUEST' ? 'sendMessageRequest' : 'sendMessage')}
                </Link>
              )}
              <Link
                className={buttonClasses({
                  size: 'lg',
                  fullWidth: true,
                  variant: messageMode ? 'secondary' : 'primary',
                })}
                href="/mentorlar"
              >
                {t('findMentor')}
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      data-hydrated={hydrated ? 'true' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="[&_.text-sm]:text-base flex min-h-[calc(100dvh-10rem)] w-full max-w-2xl flex-col"
    >
      {header}
      <p className="mt-3 text-base text-fg-muted">
        {t('description', { name: list.mentor.displayName })}
      </p>
      <p className="mt-1 text-base text-fg-muted">{t('timezone')}</p>
      {missed && (
        <p role="status" className="mt-3 text-base font-medium text-fg">
          {t('presetGone')}
        </p>
      )}

      <fieldset className="mt-6 min-w-0">
        <legend className="mb-2 font-medium text-fg">{t('pickDay')}</legend>
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2"
          role="radiogroup"
          aria-label={t('pickDay')}
          onKeyDown={radioKeys}
          data-preset-scroll
        >
          {groups.map((group) => (
            <RadioChip
              key={group.key}
              name={dayName}
              value={group.key}
              checked={group.key === day?.key}
              onSelect={() => {
                setDayKey(group.key);
                setStartsAt(undefined);
                setMissed(false);
              }}
              className="min-h-12 shrink-0 px-4"
            >
              {shortDayLabel(group.date)}
            </RadioChip>
          ))}
        </div>
      </fieldset>

      {day && (
        <fieldset className="mt-4 min-w-0">
          <legend className="mb-2 font-medium text-fg">
            {t('pickTime')} ·{' '}
            <span className="font-normal text-fg-muted">{dayLabel(day.date)}</span>
          </legend>
          <div
            ref={slotGroup}
            className="grid grid-cols-4 gap-2 sm:grid-cols-6"
            role="radiogroup"
            aria-label={t('pickTime')}
            onKeyDown={radioKeys}
            aria-invalid={needSlot || undefined}
            aria-describedby={needSlot ? slotErrorId : undefined}
            data-preset-scroll
          >
            {day.slots.map((item) => {
              const iso = new Date(item.startsAt).toISOString();
              return (
                <RadioChip
                  key={iso}
                  name={timeName}
                  value={iso}
                  checked={iso === startsAt}
                  accessibleName={t('timeLabel', { time: timeLabel(item.startsAt) })}
                  onSelect={() => {
                    setStartsAt(iso);
                    setPicked((current) => (current.fromLink ? {} : current));
                    setNeedSlot(false);
                    setMissed(false);
                  }}
                  // Kaydırınca çip sabit eylem çubuğunun altında kalmasın: pay, çubuğun konumuyla aynı formüldür.
                  className="min-h-12 scroll-mb-[calc(var(--action-bar-h,0px)+max(calc(4.5rem+env(safe-area-inset-bottom)),var(--bottom-nav-height,0px))+0.5rem)] lg:scroll-mb-4"
                >
                  {timeLabel(item.startsAt)}
                </RadioChip>
              );
            })}
          </div>
        </fieldset>
      )}

      {slot && modes.length > 1 && (
        <fieldset className="mt-5 min-w-0">
          <legend className="mb-2 font-medium text-fg">{t('mode')}</legend>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label={t('mode')}
            onKeyDown={radioKeys}
          >
            {modes.map((value) => (
              <RadioChip
                key={value}
                name={modeName}
                value={value}
                checked={value === effectiveMode}
                onSelect={() => setPicked({ mode: value })}
                className="min-h-11 px-4"
              >
                {modesT(value)}
              </RadioChip>
            ))}
          </div>
        </fieldset>
      )}
      {slot && modes.length === 1 && (
        <p className="mt-5 text-base text-fg">
          <span className="font-medium">{t('mode')}: </span>
          {modesT(modes[0]!)}
        </p>
      )}
      {slot && effectiveMode === 'IN_PERSON' && list.mentor.inPersonNote && (
        <p className="mt-2 break-words text-base text-fg-muted [overflow-wrap:anywhere]">
          {t('place', { note: list.mentor.inPersonNote })}
        </p>
      )}

      <fieldset className="mt-5 min-w-0">
        <legend className="mb-2 font-medium text-fg">{t('topic')}</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={topic === value}
              onClick={() => {
                setTopic(topic === value ? undefined : value);
                setNoteError('');
              }}
              className={`${chip(topic === value)} min-h-11 px-2.5`}
            >
              {t(`topics.${value}`)}
            </button>
          ))}
        </div>
      </fieldset>

      <Field
        className="mt-5"
        label={t('note')}
        hint={`${t('noteHint')} ${formText('counter', { count: userTextLength(note), max: noteMax })}`}
        error={noteError || undefined}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            ref={noteRef}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setNoteError('');
            }}
          />
        )}
      </Field>
      <p className="mt-3 text-base text-fg-muted">{t('emailShared')}</p>

      <ActionBar className="space-y-2 bg-bg pt-4 pb-2 lg:mt-auto lg:pt-8">
        {needSlot && (
          <p id={slotErrorId} role="alert" className="text-base text-danger">
            {t('chooseSlot')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-base text-danger">
            {errorText}
            {errorLink && (
              <>
                {' '}
                <Link
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                  href={errorLink.href}
                >
                  {errorLink.label}
                </Link>
              </>
            )}
          </p>
        )}
        {slot && effectiveMode && (
          <p className="text-center text-base text-fg-muted">
            {t('summary', {
              day: dayLabel(slot.startsAt),
              time: timeLabel(slot.startsAt),
              mode: modesT(effectiveMode),
            })}
          </p>
        )}
        <Button type="submit" size="lg" fullWidth loading={pending}>
          {pending ? t('submitting') : t('submit')}
        </Button>
      </ActionBar>
    </form>
  );
}
