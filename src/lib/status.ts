import { ProfileAccountStatus } from '../types/orbit';

export interface AccountStatusMeta {
  value: ProfileAccountStatus;
  label: string;
  dotColor: string;
  badgeClass: string;
}

export const ACCOUNT_STATUSES: AccountStatusMeta[] = [
  {
    value: 'active',
    label: 'Ativa',
    dotColor: '#1E8E3E',
    badgeClass: 'bg-[#E6F4EA] text-[#137333] dark:bg-[#1E8E3E]/20 dark:text-[#81C995]',
  },
  {
    value: 'warming',
    label: 'Aquecendo',
    dotColor: '#F29900',
    badgeClass: 'bg-[#FEF7E0] text-[#B06000] dark:bg-[#F29900]/20 dark:text-[#FDD663]',
  },
  {
    value: 'verification',
    label: 'Verificação',
    dotColor: '#1A73E8',
    badgeClass: 'bg-[#E8F0FE] text-[#1967D2] dark:bg-[#1A73E8]/20 dark:text-[#8AB4F8]',
  },
  {
    value: 'pending_payment',
    label: 'Pgto. Pendente',
    dotColor: '#9334E6',
    badgeClass: 'bg-[#F3E8FD] text-[#7627BB] dark:bg-[#9334E6]/20 dark:text-[#D7AEFB]',
  },
  {
    value: 'banned',
    label: 'Banida',
    dotColor: '#D93025',
    badgeClass: 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#D93025]/20 dark:text-[#F28B82]',
  },
];

export function getAccountStatusMeta(status?: ProfileAccountStatus): AccountStatusMeta {
  return ACCOUNT_STATUSES.find((s) => s.value === status) || ACCOUNT_STATUSES[0];
}
