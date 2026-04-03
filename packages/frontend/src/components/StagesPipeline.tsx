import React from 'react';
import { Steps } from 'antd';
import type { Stage } from '../types';

interface StagesPipelineProps {
  stages: Stage[];
  currentStage: number;
  onStageChange?: (index: number) => void;
}

const StagesPipeline: React.FC<StagesPipelineProps> = ({ stages, currentStage, onStageChange }) => {
  if (!stages || stages.length === 0) {
    return <div style={{ color: '#999' }}>暂无阶段信息</div>;
  }

  return (
    <Steps
      current={currentStage}
      onChange={onStageChange}
      items={stages.map((stage) => ({
        title: stage.name,
        status:
          stage.status === 'completed'
            ? 'finish'
            : stage.status === 'in_progress'
              ? 'process'
              : 'wait',
      }))}
      style={{ marginBottom: 24 }}
    />
  );
};

export default StagesPipeline;
