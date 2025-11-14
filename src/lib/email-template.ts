import { promises as fs } from 'fs';
import path from 'path';

type TemplateValue = string | number | boolean | null | undefined;
type TemplateVariables = Record<string, TemplateValue>;

const TEMPLATE_CACHE = new Map<string, string>();
const TEMPLATE_DIRS = [
  path.join(process.cwd(), 'templates', 'email'),
  path.join(import.meta.dirname, '..', '..', 'templates', 'email'),
];

const loadTemplate = async (templateName: string): Promise<string> => {
  const cached = TEMPLATE_CACHE.get(templateName);
  if (cached) {
    return cached;
  }

  for (const directory of TEMPLATE_DIRS) {
    const filePath = path.join(directory, `${templateName}.html`);
    try {
      const template = await fs.readFile(filePath, 'utf8');
      TEMPLATE_CACHE.set(templateName, template);
      return template;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  throw new Error(`Email template "${templateName}" was not found.`);
};

const renderEmailTemplate = async (
  templateName: string,
  variables: TemplateVariables
): Promise<string> => {
  const template = await loadTemplate(templateName);

  const variablesMap = new Map(Object.entries(variables));

  return template.replaceAll(/{{\s*(\w+)\s*}}/g, (_, key: string) => {
    const value = variablesMap.get(key);
    if (value === undefined || value === null) {
      return '';
    }
    return String(value);
  });
};

export { renderEmailTemplate };
