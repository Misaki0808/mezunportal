import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { HavuzAnswerForm } from '@/components/havuz/havuz-forms';
import { HavuzControls } from '@/components/havuz/havuz-controls';
import { BackLink, ErrorState } from '@/components/ui';
import { getHavuzQuestion } from '@/server/actions/havuz';

export const dynamic = 'force-dynamic';
export default async function HavuzQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getHavuzQuestion({ id }).catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (
    !result.ok &&
    (result.errorCode === 'RESOURCE_NOT_FOUND' || result.errorCode === 'VALIDATION_INVALID')
  )
    notFound();
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  const item = result.data;
  const t = await getTranslations('havuz');
  return (
    <div className="flex w-full min-w-0 max-w-3xl flex-col gap-5">
      <BackLink href="/havuz">{t('back')}</BackLink>
      <article className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
        <p className="text-sm font-medium text-fg-muted">{t(`categories.${item.category}`)}</p>
        <h1 className="text-2xl font-bold text-fg [overflow-wrap:anywhere]">{item.text}</h1>
        <p className="text-sm text-fg-muted">
          {item.isArchive
            ? t('archive')
            : `${item.authorName ?? t('deletedAuthor')} · ${item.authorRole ? t(`roles.${item.authorRole}`) : ''} · ${item.departmentName}`}
        </p>
        <p className="text-sm text-fg-muted">{t('interests', { count: item.interestCount })}</p>
        {item.status === 'WAITING' && <p role="status">{t('waiting')}</p>}
        {item.status === 'REVIEW' && <p role="status">{t('review')}</p>}
        {item.status === 'REJECTED' && <p role="status">{t('rejected')}</p>}
        <HavuzControls
          id={item.id}
          kind="QUESTION"
          text={item.text}
          category={item.category}
          isMine={item.isMine}
          canEdit={
            ['WAITING', 'REVIEW'].includes(item.status) && item.visibleAt.getTime() > Date.now()
          }
          published={item.status === 'PUBLISHED'}
        />
      </article>
      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('answers', { count: item.answerCount })}</h2>
        {item.answers.length === 0 && <p className="text-fg-muted">{t('noAnswers')}</p>}
        {item.answers.map((answer) => (
          <article
            key={answer.id}
            className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
          >
            {answer.isSelected && (
              <span className="text-sm font-semibold text-success">{t('best')}</span>
            )}
            <p className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{answer.text}</p>
            <p className="text-sm text-fg-muted">
              {answer.isArchive
                ? t('archive')
                : `${answer.authorName ?? t('deletedAuthor')} · ${answer.authorRole ? t(`roles.${answer.authorRole}`) : ''} · ${answer.departmentName}`}
            </p>
            <p className="text-sm text-fg-muted">{t('likes', { count: answer.likeCount })}</p>
            {answer.status === 'WAITING' && <p role="status">{t('waiting')}</p>}
            {answer.status === 'REVIEW' && <p role="status">{t('review')}</p>}
            {answer.status === 'REJECTED' && <p role="status">{t('rejected')}</p>}
            <HavuzControls
              id={answer.id}
              kind="ANSWER"
              text={answer.text}
              isMine={answer.isMine}
              canEdit={
                ['WAITING', 'REVIEW'].includes(answer.status) &&
                answer.visibleAt.getTime() > Date.now()
              }
              published={answer.status === 'PUBLISHED'}
              canSelect={item.isMine}
              isSelected={answer.isSelected}
            />
          </article>
        ))}
      </section>
      {item.status === 'PUBLISHED' && <HavuzAnswerForm questionId={item.id} />}
    </div>
  );
}
