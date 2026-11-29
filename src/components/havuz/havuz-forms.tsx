'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Field, Textarea } from '@/components/ui';
import { useAction } from '@/components/ui/use-action';
import { useHydrated } from '@/hooks/use-hydrated';
import {
  HAVUZ_CATEGORIES,
  createHavuzAnswerSchema,
  createHavuzQuestionSchema,
  type CreateHavuzQuestion,
} from '@/contracts/havuz';
import { createHavuzAnswer, createHavuzQuestion } from '@/server/actions/havuz';

export function HavuzQuestionForm() {
  const hydrated = useHydrated();
  const t = useTranslations('havuz');
  const router = useRouter();
  const action = useAction();
  const [text, setText] = useState('');
  const [category, setCategory] = useState<CreateHavuzQuestion['category']>('CAMPUS');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      data-hydrated={hydrated ? 'true' : undefined}
      className="flex w-full min-w-0 max-w-3xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = createHavuzQuestionSchema.safeParse({ text, category });
        if (!parsed.success) {
          setInvalid(true);
          document.querySelector<HTMLTextAreaElement>('textarea[name=havuzQuestion]')?.focus();
          return;
        }
        setInvalid(false);
        void action.run(() => createHavuzQuestion(parsed.data), {
          success: t('sent'),
          onOk: (result) => router.push(`/havuz/${result.id}`),
        });
      }}
      noValidate
    >
      <p className="rounded-card bg-surface-muted p-4 text-sm text-fg-muted">{t('announcement')}</p>
      <label className="flex flex-col gap-2 font-medium">
        {t('category')}
        <select
          className="min-h-11 rounded-control border border-border bg-surface px-3 text-base"
          value={category}
          onChange={(event) => setCategory(event.target.value as CreateHavuzQuestion['category'])}
        >
          {HAVUZ_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`categories.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <Field
        label={t('question')}
        hint={t('questionHint')}
        error={invalid ? t('invalid') : undefined}
        required
      >
        {(control) => (
          <Textarea
            {...control}
            name="havuzQuestion"
            rows={5}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setInvalid(false);
            }}
          />
        )}
      </Field>
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      <Button type="submit" loading={action.busy}>
        {t('submitQuestion')}
      </Button>
    </form>
  );
}
export function HavuzAnswerForm({ questionId }: { questionId: string }) {
  const hydrated = useHydrated();
  const t = useTranslations('havuz');
  const router = useRouter();
  const action = useAction();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      data-hydrated={hydrated ? 'true' : undefined}
      className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = createHavuzAnswerSchema.safeParse({ questionId, text });
        if (!parsed.success) {
          setInvalid(true);
          document.querySelector<HTMLTextAreaElement>('textarea[name=havuzAnswer]')?.focus();
          return;
        }
        setInvalid(false);
        void action.run(() => createHavuzAnswer(parsed.data), {
          success: t('sent'),
          onOk: () => {
            setText('');
            router.refresh();
          },
        });
      }}
      noValidate
    >
      <Field
        label={t('answer')}
        hint={t('answerHint')}
        error={invalid ? t('invalid') : undefined}
        required
      >
        {(control) => (
          <Textarea
            {...control}
            name="havuzAnswer"
            rows={4}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setInvalid(false);
            }}
          />
        )}
      </Field>
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      <Button type="submit" loading={action.busy}>
        {t('submitAnswer')}
      </Button>
    </form>
  );
}
