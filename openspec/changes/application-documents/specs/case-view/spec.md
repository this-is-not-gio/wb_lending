## MODIFIED Requirements

### Requirement: Activity history and documents
The case page SHALL list activity history newest first, each entry showing the actor, the action, the role, the status change and the time. A Documents card SHALL list the application's attached documents, each with its label, file name, size, upload time and a download link; a case with no documents SHALL say no documents were captured.

#### Scenario: History order
- **WHEN** a case with several history entries renders
- **THEN** the most recent entry is listed first

#### Scenario: Documents listed
- **WHEN** a user opens a case created with a Government ID and a payslip
- **THEN** the Documents card lists both with download links

#### Scenario: Case without documents
- **WHEN** a case with no attached documents renders
- **THEN** the Documents card says no documents were captured and shows no "Phase 2" label
