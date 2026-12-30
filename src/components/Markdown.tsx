import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Text written by the AI. HTML inside it is shown as text and never run. */
const Markdown = ({ children, className = '' }: { children: string; className?: string }) => (
  <div className={`prose dark:prose-invert max-w-none break-words prose-pre:overflow-x-auto prose-pre:bg-gray-900 prose-pre:text-gray-100 prose-code:before:content-none prose-code:after:content-none ${className}`}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
      a: ({ node: _, ...p }) => <a {...p} target="_blank" rel="noopener noreferrer" />,
      table: ({ node: _, ...p }) => <div className="overflow-x-auto"><table {...p} /></div>,
    }}>{children}</ReactMarkdown>
  </div>
);

export default Markdown;
