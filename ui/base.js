/* Message and diff builders shared by the app and the preview. */
const Tm=(k,x,d='',o='')=>({r:'t',k,x,d,o}),A=x=>({r:'a',x}),Um=x=>({r:'u',x});
const F=(n,a,d,diff,isNew)=>({n,a,d,diff,isNew});
const L=t=>t.split('\n');
const AGENTS_MD=`# Global agent instructions

Every agent SI starts reads this file. A project's own AGENTS.md adds to it.

## Working style
- Work on a branch or worktree; never commit to main directly
- Run the project's tests before saying a task is done
- Ask before installing global packages or touching files outside the project

## Where things are
- Skills: ~/.agents/skills, linked into each tool
- Worktrees: ~/.agents/worktrees/<project>-<task>
`;
