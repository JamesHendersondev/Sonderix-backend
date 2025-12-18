import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';

type CodePath = SuccessPath | ErrorPath;

const parseCode = (path: CodePath): ApiResponse => {
  const [prefix, ...rest] = path.split('.');
  const category = prefix.replace(/^[ES]-/, '');
  const action = rest.join('.');

  const codeMap = prefix.startsWith('S-') ? successCodes : ErrorCodes;
  const categoryObj = codeMap[category as keyof typeof codeMap];

  if (!categoryObj) {
    throw new Error(`Invalid code category: ${category}`);
  }

  const code = categoryObj[action as keyof typeof categoryObj] as ApiResponse;

  if (!code) {
    throw new Error(`Invalid code action: ${action} in category ${category}`);
  }

  return code;
};

const isSuccessPath = (path: CodePath): path is SuccessPath => {
  return path.startsWith('S-');
};

const isErrorPath = (path: CodePath): path is ErrorPath => {
  return path.startsWith('E-');
};

export { isErrorPath, isSuccessPath, parseCode };
export type { CodePath };
