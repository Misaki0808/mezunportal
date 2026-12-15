'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ActionBar,
  Button,
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
  useAction,
} from '@/components/ui';
import { companyPostingSchema } from '@/contracts/company-postings';
import { submitCompanyPosting } from '@/server/actions/company-postings';
import { useHydrated } from '@/hooks/use-hydrated';

export function CompanyPostingForm() {
  const t = useTranslations('companyAccount');
  const hydrated = useHydrated();
  const jobs = useTranslations('jobs');
  const router = useRouter();
  const action = useAction();
  const [kind, setKind] = useState<'INTERNSHIP' | 'JOB'>('INTERNSHIP');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [isRemote, setRemote] = useState(false);
  const [description, setDescription] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [deadlineOn, setDeadline] = useState('');
  const [invalid, setInvalid] = useState<string[]>([]);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  return (
    <form
      data-hydrated={hydrated || undefined}
      className="space-y-4 rounded-card border border-border bg-surface p-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const value = {
          kind,
          title,
          location: location.trim() || null,
          isRemote,
          description,
          applyUrl: applyUrl.trim() || null,
          deadlineOn,
        };
        const parsed = companyPostingSchema.safeParse(value);
        const fields = parsed.success
          ? []
          : parsed.error.issues.map((issue) => String(issue.path[0]));
        if (!isRemote && !location.trim()) fields.push('location');
        if (!applyUrl.trim()) fields.push('applyUrl');
        if (fields.length || !parsed.success) {
          setInvalid(fields);
          refs.current[fields[0]!]?.focus();
          return;
        }
        setInvalid([]);
        void action.run(() => submitCompanyPosting(parsed.data), {
          success: t('postingSent'),
          onOk: () => router.push('/firma/ilanlarim'),
        });
      }}
    >
      <Field label={jobs('kind')} required>
        {(props) => (
          <Select
            {...props}
            value={kind}
            onChange={(event) => setKind(event.target.value as 'INTERNSHIP' | 'JOB')}
          >
            <option value="INTERNSHIP">{jobs('INTERNSHIP')}</option>
            <option value="JOB">{jobs('JOB')}</option>
          </Select>
        )}
      </Field>
      <Field
        label={jobs('titleLabel')}
        required
        error={invalid.includes('title') ? t('postingInvalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            ref={(node) => {
              refs.current.title = node;
            }}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field
        label={jobs('locationLabel')}
        error={invalid.includes('location') ? t('postingInvalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            ref={(node) => {
              refs.current.location = node;
            }}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        )}
      </Field>
      <Checkbox
        label={t('postingRemote')}
        checked={isRemote}
        onChange={(event) => setRemote(event.target.checked)}
      />
      <Field
        label={jobs('descriptionLabel')}
        required
        error={invalid.includes('description') ? t('postingInvalid') : undefined}
      >
        {(props) => (
          <Textarea
            {...props}
            ref={(node) => {
              refs.current.description = node;
            }}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </Field>
      <Field
        label={jobs('applyUrl')}
        required
        error={invalid.includes('applyUrl') ? t('postingInvalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            ref={(node) => {
              refs.current.applyUrl = node;
            }}
            inputMode="url"
            type="url"
            value={applyUrl}
            onChange={(event) => setApplyUrl(event.target.value)}
          />
        )}
      </Field>
      <Field
        label={jobs('deadline')}
        hint={jobs('deadlineHint')}
        required
        error={invalid.includes('deadlineOn') ? t('postingInvalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            ref={(node) => {
              refs.current.deadlineOn = node;
            }}
            type="date"
            value={deadlineOn}
            onChange={(event) => setDeadline(event.target.value)}
          />
        )}
      </Field>
      <ActionBar className="py-2 lg:py-0">
        {action.error && (
          <p role="alert" className="mb-2 text-danger">
            {action.error}
          </p>
        )}
        <Button type="submit" loading={action.busy} className="w-full lg:w-auto">
          {t('newPosting')}
        </Button>
      </ActionBar>
    </form>
  );
}
