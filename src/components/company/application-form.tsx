'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { companyApplicationSchema } from '@/contracts/company-account';
import { Button, Field, Input, Select, useAction } from '@/components/ui';
import { submitCompanyApplication } from '@/server/actions/company-account';
import { useHydrated } from '@/hooks/use-hydrated';

type Department = {
  id: string;
  name: string;
  faculty: { name: string; university: { name: string } };
};
export function CompanyApplicationForm({ departments }: { departments: Department[] }) {
  const t = useTranslations('companyAccount');
  const router = useRouter();
  const hydrated = useHydrated();
  const action = useAction();
  const [companyName, setCompanyName] = useState('');
  const [contactTitle, setContactTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [invalid, setInvalid] = useState<string[]>([]);
  const selectedDepartment = departments.find((department) => department.id === departmentId);
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = companyApplicationSchema.safeParse({ companyName, contactTitle, departmentId });
    if (!parsed.success) {
      const fields = parsed.error.issues.map((issue) => String(issue.path[0]));
      setInvalid(fields);
      document.querySelector<HTMLElement>(`[name="${fields[0]}"]`)?.focus();
      return;
    }
    setInvalid([]);
    void action.run(() => submitCompanyApplication(parsed.data), {
      success: t('success'),
      onOk: () => router.refresh(),
    });
  }
  return (
    <form
      noValidate
      onSubmit={submit}
      data-hydrated={hydrated ? 'true' : undefined}
      className="flex flex-col gap-4"
    >
      <p className="text-fg-muted">{t('emailHint')}</p>
      <Field
        label={t('companyName')}
        required
        error={invalid.includes('companyName') ? t('invalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            name="companyName"
            autoComplete="organization"
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
          />
        )}
      </Field>
      <Field
        label={t('contactTitle')}
        required
        error={invalid.includes('contactTitle') ? t('invalid') : undefined}
      >
        {(props) => (
          <Input
            {...props}
            name="contactTitle"
            autoComplete="organization-title"
            value={contactTitle}
            onChange={(event) => setContactTitle(event.target.value)}
          />
        )}
      </Field>
      <Field
        label={t('department')}
        required
        hint={
          selectedDepartment
            ? `${selectedDepartment.name} · ${selectedDepartment.faculty.name} · ${selectedDepartment.faculty.university.name}`
            : undefined
        }
        error={invalid.includes('departmentId') ? t('invalid') : undefined}
      >
        {(props) => (
          <Select
            {...props}
            name="departmentId"
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
          >
            <option value="">{t('chooseDepartment')}</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name} · {department.faculty.name} · {department.faculty.university.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {action.error && (
        <p role="alert" className="text-danger">
          {action.error}
        </p>
      )}
      <Button type="submit" size="lg" fullWidth loading={action.busy}>
        {action.busy ? t('sending') : t('submit')}
      </Button>
    </form>
  );
}
