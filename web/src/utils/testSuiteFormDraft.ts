import type { RouteLocationRaw } from 'vue-router'
import type {
  TestSuiteGitAuthMethod,
  TestSuitePayload,
  TestSuitePreviewResult,
} from '@/api/client'

const DRAFT_KEY = 'dg:test-suite-form-draft'
const REPO_RETURN_KEY = 'dg:repo-form-return-to-test-suite'

export type TestSuiteFormDraft = {
  version: 1
  returnRoute: {
    name: 'test-suite-create' | 'test-suite-edit'
    params?: { id: string }
  }
  form: TestSuitePayload
  repositoryIds: string[]
  gitRepoPick: 'reuse' | 'custom'
  slugTouched: boolean
  gitCredentialChosen: boolean
  gitAuthMethod: TestSuiteGitAuthMethod
  gitAuthPanel: number | undefined
  gitAccessToken: string
  gitSshKey: string
  tokenConfigured: boolean
  sshConfigured: boolean
  probeOk: boolean | null
  probePreview: TestSuitePreviewResult | null
}

export function saveTestSuiteFormDraft(draft: TestSuiteFormDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* quota / private mode */
  }
}

export function loadTestSuiteFormDraft(): TestSuiteFormDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as TestSuiteFormDraft
    if (parsed?.version !== 1) return null
    return parsed
  } catch {
    return null
  }
}

export function clearTestSuiteFormDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

export function setRepositoryFormReturnToTestSuite(route: TestSuiteFormDraft['returnRoute']) {
  try {
    sessionStorage.setItem(REPO_RETURN_KEY, JSON.stringify(route))
  } catch {
    /* ignore */
  }
}

export function peekRepositoryFormReturnToTestSuite(): TestSuiteFormDraft['returnRoute'] | null {
  try {
    const raw = sessionStorage.getItem(REPO_RETURN_KEY)
    if (!raw) return null
    return JSON.parse(raw) as TestSuiteFormDraft['returnRoute']
  } catch {
    return null
  }
}

export function clearRepositoryFormReturnToTestSuite() {
  try {
    sessionStorage.removeItem(REPO_RETURN_KEY)
  } catch {
    /* ignore */
  }
}

export function repositoryReturnLocationWithRestore(
  route: TestSuiteFormDraft['returnRoute'],
): RouteLocationRaw {
  if (route.name === 'test-suite-edit' && route.params?.id) {
    return {
      name: 'test-suite-edit',
      params: { id: route.params.id },
      query: { restore: '1' },
    }
  }
  return { name: 'test-suite-create', query: { restore: '1' } }
}