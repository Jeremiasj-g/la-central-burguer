'use client';

import { memo } from 'react';
import { Streamdown } from 'streamdown';

export const AssistantMarkdown = memo(function AssistantMarkdown({text, streaming = false}: {text:string; streaming?:boolean}) {
  return (
    <Streamdown
      mode={streaming ? 'streaming' : 'static'}
      isAnimating={streaming}
      disallowedElements={['img','iframe','video','audio','script','style','object','embed','form','button']}
      className="min-w-0 max-w-full break-words text-sm leading-relaxed text-neutral-900 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_strong]:font-semibold [&_a]:text-central-ember [&_a]:underline [&_blockquote]:border-neutral-300 [&_blockquote]:text-neutral-600 [&_pre]:max-w-full [&_pre]:overflow-x-auto"
    >{text}</Streamdown>
  );
});
