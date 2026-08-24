import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, ChevronDown, ChevronRight, HardDrive, Folder } from 'lucide-react';
import { FileItem } from '../../types/ide';
import { AgentSkill } from '../../types/skill';
import { SkillService, SKILL_TEMPLATE } from '../../services/skills/skillService';
import { PanelMast } from '../layout/PanelMast';

interface SkillsPanelProps {
  files: FileItem[];
  onUpdateFiles: (files: FileItem[]) => void;
}

export const SkillsPanel: React.FC<SkillsPanelProps> = ({ files, onUpdateFiles }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const skills = useMemo(() => {
    void refreshKey;
    return SkillService.getAllSkills(files);
  }, [files, refreshKey]);

  const enabledCount = skills.filter(s => s.enabled).length;

  const toggleSkill = (skill: AgentSkill) => {
    SkillService.setSkillEnabled(skill.id, !skill.enabled);
    setRefreshKey(k => k + 1);
  };

  const handleNew = () => {
    const name = window.prompt('Skill folder name (e.g. my-api-patterns):', 'my-skill');
    if (!name) return;
    const { files: next, path } = SkillService.createSkillInWorkspace(files, name, SKILL_TEMPLATE);
    onUpdateFiles(next);
    setRefreshKey(k => k + 1);
    setExpandedId(path.replace(/\/SKILL\.md$/i, ''));
  };

  return (
    <div className="h-full flex flex-col text-ink select-none overflow-hidden">
      <PanelMast
        eyebrow="Observatory · skill library"
        title="Agent skills"
        accent="spectrum"
        action={
          <button
            onClick={handleNew}
            className="interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[10px] text-spectrum border border-spectrum/30 hover:bg-spectrum/10 transition-colors"
          >
            <Plus className="w-3 h-3" />
            New skill
          </button>
        }
      />

      {/* Info strip */}
      <div className="px-4 py-2.5 border-b border-line bg-panel/30">
        <p className="font-mono text-[10px] text-faint leading-relaxed">
          Add <code className="text-moon font-mono">skills/your-skill/SKILL.md</code> to this repo or your workspace.
          The agent reads matching skills on every task.{' '}
          <span className="text-spectrum">{enabledCount}/{skills.length} enabled</span>
        </p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto panel-scroll p-4 flex flex-col gap-2">
        {skills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <BookOpen className="w-8 h-8 text-faint opacity-40" />
            <p className="text-[13px] text-moon">No skills yet</p>
            <p className="font-mono text-[10px] text-faint max-w-xs">
              Create a skill or add SKILL.md under <code>skills/</code> in the project folder.
            </p>
          </div>
        ) : (
          skills.map(skill => (
            <SkillRow
              key={skill.id}
              skill={skill}
              expanded={expandedId === skill.id}
              onToggleExpand={() => setExpandedId(expandedId === skill.id ? null : skill.id)}
              onToggleEnabled={() => toggleSkill(skill)}
            />
          ))
        )}
      </div>
    </div>
  );
};

// ─── Skill row ────────────────────────────────────────────────────────────────

function SkillRow({
  skill,
  expanded,
  onToggleExpand,
  onToggleEnabled,
}: {
  skill: AgentSkill;
  expanded: boolean;
  onToggleExpand: () => void;
  onToggleEnabled: () => void;
}) {
  return (
    <div className={[
      'obs-card obs-card--interactive overflow-hidden transition-all',
      skill.enabled ? '' : 'opacity-55',
    ].join(' ')}>
      {/* Header row */}
      <div className="flex items-start gap-2.5 px-3 py-3">

        {/* Expand chevron */}
        <button
          onClick={onToggleExpand}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse skill' : 'Expand skill'}
          className="interactive mt-0.5 text-faint hover:text-moon shrink-0 w-5 h-5 flex items-center justify-center"
        >
          {expanded
            ? <ChevronDown className="w-3.5 h-3.5" />
            : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className="font-mono text-[12px] text-ink font-medium">{skill.name}</span>
            <span className={[
              'badge',
              skill.source === 'bundled' ? 'badge-flare' : 'badge-ion',
            ].join(' ')}>
              {skill.source === 'bundled'
                ? <><HardDrive className="w-2.5 h-2.5" /> repo</>
                : <><Folder className="w-2.5 h-2.5" /> workspace</>}
            </span>
          </div>
          <p className="font-mono text-[10px] text-moon leading-snug">
            {skill.description || 'No description in frontmatter.'}
          </p>
          <p className="font-mono text-[9px] text-faint mt-1 truncate">{skill.path}</p>
        </div>

        {/* Toggle */}
        <button
          role="switch"
          aria-checked={skill.enabled}
          onClick={onToggleEnabled}
          title={skill.enabled ? 'Disable skill' : 'Enable skill'}
          className="toggle shrink-0 mt-0.5"
        >
          <span className="toggle__knob" />
        </button>
      </div>

      {/* Expanded body */}
      {expanded && (
        <pre
          className="border-t border-line px-3 py-3 font-mono text-[10px] text-moon whitespace-pre-wrap max-h-64 overflow-auto leading-relaxed"
          style={{ background: 'var(--color-deepwell)' }}
        >
          {skill.body || '(empty skill body)'}
        </pre>
      )}
    </div>
  );
}
