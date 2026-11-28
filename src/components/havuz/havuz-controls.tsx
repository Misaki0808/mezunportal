'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Field, Modal, Textarea } from '@/components/ui';
import { useAction } from '@/components/ui/use-action';
import { useHydrated } from '@/hooks/use-hydrated';
import {
  HAVUZ_CATEGORIES,
  havuzReportSchema,
  updateHavuzAnswerSchema,
  updateHavuzQuestionSchema,
  type CreateHavuzQuestion,
} from '@/contracts/havuz';
import {
  deleteHavuzAnswer,
  deleteHavuzQuestion,
  interestHavuzQuestion,
  likeHavuzAnswer,
  reportHavuz,
  selectHavuzAnswer,
  updateHavuzAnswer,
  updateHavuzQuestion,
} from '@/server/actions/havuz';

type Props = {
  id: string;
  kind: 'QUESTION' | 'ANSWER';
  text: string;
  category?: CreateHavuzQuestion['category'];
  isMine: boolean;
  canEdit: boolean;
  published: boolean;
  canSelect?: boolean;
  isSelected?: boolean;
};
export function HavuzControls(props: Props) {
  const hydrated = useHydrated();
  const t = useTranslations('havuz');
  const ui = useTranslations('ui');
  const named = (actionName: string) =>
    ui('namedAction', { action: actionName, target: props.text });
  const router = useRouter();
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [text, setText] = useState(props.text);
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState<CreateHavuzQuestion['category']>(
    props.category ?? 'OTHER',
  );
  const [invalid, setInvalid] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const refresh = () => router.refresh();
  const toggle = () =>
    props.kind === 'QUESTION'
      ? interestHavuzQuestion({ id: props.id })
      : likeHavuzAnswer({ id: props.id });
  const remove = () =>
    props.kind === 'QUESTION'
      ? deleteHavuzQuestion({ id: props.id })
      : deleteHavuzAnswer({ id: props.id });
  return (
    <div data-hydrated={hydrated ? 'true' : undefined} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {!props.isMine && props.published && (
          <Button
            variant="secondary"
            aria-label={named(props.kind === 'QUESTION' ? t('interest') : t('like'))}
            loading={action.busy}
            onClick={() => void action.run(toggle, { onOk: refresh })}
          >
            {props.kind === 'QUESTION' ? t('interest') : t('like')}
          </Button>
        )}
        {props.canSelect && props.published && (
          <Button
            variant="secondary"
            aria-label={named(props.isSelected ? t('clearBest') : t('selectBest'))}
            loading={action.busy}
            onClick={() =>
              void action.run(() => selectHavuzAnswer({ id: props.id }), {
                success: (result) => (result.selected ? t('selected') : t('selectionCleared')),
                onOk: refresh,
              })
            }
          >
            {props.isSelected ? t('clearBest') : t('selectBest')}
          </Button>
        )}
        {props.isMine && props.canEdit && (
          <Button
            variant="secondary"
            aria-label={named(t('edit'))}
            onClick={() => setEditing(true)}
          >
            {t('edit')}
          </Button>
        )}
        {props.isMine && (
          <Button
            variant="secondary"
            aria-label={named(t('delete'))}
            onClick={() => setDeleting(true)}
          >
            {t('delete')}
          </Button>
        )}
        {!props.isMine && props.published && (
          <Button
            variant="secondary"
            aria-label={named(t('report'))}
            onClick={() => setReporting(true)}
          >
            {t('report')}
          </Button>
        )}
      </div>
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      <Modal
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('delete')}
        description={t('deleteConfirm')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              {t('cancel')}
            </Button>
            <Button
              loading={action.busy}
              onClick={() =>
                void action.run(remove, {
                  onOk: () => {
                    setDeleting(false);
                    if (props.kind === 'QUESTION') router.push('/havuz');
                    else refresh();
                  },
                })
              }
            >
              {t('delete')}
            </Button>
          </>
        }
      >
        {action.error && (
          <p role="alert" className="text-danger">
            {action.error}
          </p>
        )}
      </Modal>
      <Modal open={reporting} onClose={() => setReporting(false)} title={t('report')}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = havuzReportSchema.safeParse({
              id: props.id,
              target: props.kind,
              reason,
            });
            if (!parsed.success) {
              setInvalid(true);
              reasonRef.current?.focus();
              return;
            }
            setInvalid(false);
            void action.run(() => reportHavuz(parsed.data), {
              success: t('reported'),
              onOk: () => {
                setReason('');
                setReporting(false);
              },
            });
          }}
          noValidate
        >
          <Field label={t('reportReason')} required error={invalid ? t('invalid') : undefined}>
            {(control) => (
              <Textarea
                {...control}
                ref={reasonRef}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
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
            {t('reportSubmit')}
          </Button>
        </form>
      </Modal>
      <Modal open={editing} onClose={() => setEditing(false)} title={t('edit')}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed =
              props.kind === 'QUESTION'
                ? updateHavuzQuestionSchema.safeParse({ id: props.id, text, category })
                : updateHavuzAnswerSchema.safeParse({ id: props.id, text });
            if (!parsed.success) {
              setInvalid(true);
              textRef.current?.focus();
              return;
            }
            setInvalid(false);
            void action.run(
              () =>
                props.kind === 'QUESTION'
                  ? updateHavuzQuestion({ id: props.id, text, category })
                  : updateHavuzAnswer({ id: props.id, text }),
              {
                success: t('saved'),
                onOk: () => {
                  setEditing(false);
                  refresh();
                },
              },
            );
          }}
          noValidate
        >
          {props.kind === 'QUESTION' && (
            <label className="flex flex-col gap-2">
              {t('category')}
              <select
                className="min-h-11 rounded-control border border-border bg-surface px-3 text-base"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as CreateHavuzQuestion['category'])
                }
              >
                {HAVUZ_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {t(`categories.${value}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field
            label={props.kind === 'QUESTION' ? t('question') : t('answer')}
            required
            error={invalid ? t('invalid') : undefined}
          >
            {(control) => (
              <Textarea
                {...control}
                ref={textRef}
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
            {t('save')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
