import { readFileSpans } from './file-spans.js';
import { isSilencedMessage } from './silence-messages.js';
import type { Linter } from 'eslint';
import type { FileSpans } from './file-spans.js';

const BYTE_ORDER_MARK = '\uFEFF';

const spansByFilename = new Map<string, FileSpans>();

function withoutFix(message: Linter.LintMessage): Linter.LintMessage {
  const reportedMessage = {
    ...message 
  };

  delete reportedMessage.fix;

  return reportedMessage;
}

export function createProcessor(meta: {
  name: string;
  version: string 
}): Linter.Processor {
  return {
    meta: {
      name: `${meta.name}/twig`,
      version: meta.version 
    },
    supportsAutofix: true,
    preprocess(text, filename) {
      const textWithoutByteOrderMark = text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;

      spansByFilename.set(filename, readFileSpans(textWithoutByteOrderMark));

      return [text];
    },
    postprocess(messages, filename) {
      const spans = spansByFilename.get(filename);

      spansByFilename.delete(filename);

      const fileMessages = messages.flat();

      if (!spans) {
        return fileMessages;
      }

      const reportedMessages = fileMessages.filter((message) => !isSilencedMessage(message, spans));

      return spans.hasParseErrors ? reportedMessages.map(withoutFix) : reportedMessages;
    },
  };
}
