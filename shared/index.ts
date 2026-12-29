import { blood } from './actions/blood';
import { papers } from './actions/papers';
import { pay } from './actions/pay';
import { account } from './actions/account';
import { clinical } from './actions/clinical';
import { desk } from './actions/desk';
import { manage } from './actions/manage';
import { insurance } from './actions/insurance';
import { lead } from './actions/lead';
import { notices } from './actions/notices';
import { patient } from './actions/patient';
import { setup } from './actions/setup';
import { work } from './actions/work';

export const actions = { ...account, ...patient, ...clinical, ...desk, ...manage, ...insurance, ...setup, ...lead, ...work, ...blood, ...pay, ...papers, ...notices };
export type AllActions = typeof actions;
