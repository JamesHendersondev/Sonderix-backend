import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

export type Environment = 'development' | 'test' | 'production';

interface EnvLoaderOptions {
  env?: Environment;
  envPath?: string;
  override?: boolean;
}

let envLoaded = false;

const detectEnvironment = (): Environment => {
  const nodeEnv = process.env.NODE_ENV?.toLowerCase();

  switch (nodeEnv) {
    case 'development':
    case 'dev':
      return 'development';
    case 'test':
    case 'testing':
      return 'test';
    case 'production':
    case 'prod':
      return 'production';
    default:
      return 'development';
  }
};

const getCurrentEnvironment = (): Environment => {
  if (!envLoaded) {
    console.warn(
      'Warning: getCurrentEnvironment() called before loadEnvFile(). Please call loadEnvFile() first to ensure environment is properly configured.'
    );
  }
  return detectEnvironment();
};

const envFileExists = (
  env: Environment,
  envPath: string = process.cwd()
): boolean => {
  const envFileMap: Record<Environment, string> = {
    development: '.env',
    test: '.env.test',
    production: '.env.production',
  };

  const envFilePath = path.resolve(envPath, envFileMap[env]);
  return fs.existsSync(envFilePath);
};

const loadEnvFile = (
  options: EnvLoaderOptions = {}
): dotenv.DotenvConfigOutput => {
  const {
    env = detectEnvironment(),
    envPath = process.cwd(),
    override = true,
  } = options;

  if (options.env) {
    process.env.NODE_ENV = options.env;
  } else if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = env;
  }

  const envFileMap: Record<Environment, string> = {
    development: '.env',
    test: '.env.test',
    production: '.env.production',
  };

  const envFileName = envFileMap[env];
  const envFilePath = path.resolve(envPath, envFileName);

  if (!fs.existsSync(envFilePath)) {
    throw new Error(
      `Environment file not found: ${envFilePath}\n` +
        `Please create a ${envFileName} file in your project root.`
    );
  }

  const result = dotenv.config({
    path: envFilePath,
    override,
    quiet: true,
  });

  if (result.error) {
    throw new Error(`Failed to load environment file: ${result.error.message}`);
  }

  envLoaded = true;

  return result;
};

export { envFileExists, getCurrentEnvironment, loadEnvFile };
