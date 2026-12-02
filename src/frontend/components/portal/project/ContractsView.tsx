
import ContractManager from "@/frontend/components/portal/ContractManager";
import StartContractWorkflow from "@/frontend/components/portal/StartContractWorkflow";
import ContractSignature from "@/frontend/components/portal/ContractSignature";

import {
  panel,
  type loadProjectWorkspace,
} from "@/backend/projects/workspace";

type Workspace = Awaited<ReturnType<typeof loadProjectWorkspace>>;

type ContractsViewProps = {
  data: Workspace;
};

export default function ContractsView({
  data,
}: ContractsViewProps) {
  const {
    lang,
    es,
    user,
    project,
    contractsResult,
    contracts,
    canManage,
    workflowResult,
    workflowInfo,
    frozenReviewResult,
  } = data;

  return (
    <div className="min-w-0 space-y-6">
      {contractsResult.error ? (
        <div className={panel}>
          <p className="text-sm text-rose-700 dark:text-rose-300">
            {es
              ? "No se pudieron cargar los contratos."
              : "Unable to load contracts."}
          </p>
        </div>
      ) : (
        <div className="min-w-0 space-y-5">
          <ContractManager
            lang={lang}
            projectId={project.id}
            currency={project.currency}
            contracts={contracts}
            canManage={canManage}
          />

          {canManage && (
            <StartContractWorkflow
              lang={lang}
              projectId={project.id}
              workflowInfo={workflowInfo}
              workflowLoadError={Boolean(workflowResult?.error)}
              contracts={contracts
                .filter(
                  (contract) =>
                    contract.status === "draft" &&
                    (contract.created_by === user.id ||
                      Boolean(workflowInfo[contract.id]))
                )
                .map((contract) => ({
                  id: contract.id,
                  version: contract.version,
                  canPrepare: contract.created_by === user.id,
                }))}
            />
          )}

          {canManage && (
            <ContractSignature
              lang={lang}
              reviews={Object.values(
                frozenReviewResult.reviews
              ).sort(
                (a, b) =>
                  b.terms.version - a.terms.version
              )}
              loadError={frozenReviewResult.failed}
            />
          )}
        </div>
      )}
    </div>
  );
}
