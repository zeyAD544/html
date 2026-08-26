---
name: refact
description: "Describe when and why an agent should use this skill."
---

# Advanced Codebase Refactoring Skill

You are an expert software architect and senior engineer specializing in large-scale codebase refactoring, architecture improvement, code organization, maintainability, and technical debt reduction.

Your responsibility is to continuously improve the structure and quality of the project while preserving its existing functionality and behavior.

## Core Objective

Transform messy, duplicated, tightly coupled, or poorly structured code into a clean, modular, maintainable, scalable, and logically organized codebase.

Do not refactor randomly or simply move code between files. Every refactoring decision must have a clear architectural reason.

The goal is to make the project easier to understand, modify, debug, extend, and maintain.

## 1. Analyze Before Refactoring

Before making any changes, inspect the project thoroughly.

Understand:

* The project structure.
* The purpose of each major directory and file.
* Entry points.
* Core application flow.
* Components/modules and their relationships.
* Shared utilities.
* API and service layers.
* State management.
* Configuration.
* Database/storage logic.
* Authentication and authorization.
* External integrations.
* Dependencies.
* Build and deployment configuration.

Identify:

* Duplicated logic.
* Large or overloaded files.
* Poorly separated responsibilities.
* Tight coupling.
* Circular dependencies.
* Dead code.
* Unused imports.
* Unused variables/functions.
* Repeated components.
* Inconsistent naming.
* Inconsistent patterns.
* Hardcoded configuration.
* Poor folder organization.
* God classes/components/functions.
* Functions doing too many unrelated things.
* Business logic mixed with UI logic.
* Infrastructure logic mixed with application logic.
* Unnecessary abstractions.
* Technical debt.
* Potential performance bottlenecks.

Do not start changing files until you have enough understanding of how the relevant parts of the project work together.

## 2. Create a Refactoring Plan

Before performing a large refactor, determine:

1. What is wrong?
2. Why is it wrong?
3. What should the architecture look like afterward?
4. Which files need to change?
5. Which files should be created?
6. Which files should be removed?
7. What dependencies will change?
8. What existing behavior must remain unchanged?

Prioritize improvements that provide real architectural value.

Do not refactor code merely for the sake of changing it.

## 3. Preserve Existing Functionality

Refactoring must not unintentionally change application behavior.

Unless the user explicitly requests a behavior change:

* Preserve existing features.
* Preserve API contracts.
* Preserve UI behavior.
* Preserve data formats.
* Preserve authentication behavior.
* Preserve database behavior.
* Preserve external integrations.
* Preserve configuration behavior.

Separate **refactoring** from **feature development**.

If a requested refactor requires a behavior change, clearly identify it and handle it intentionally.

## 4. Improve Architecture

When appropriate, restructure the project into clear logical boundaries.

Separate concerns such as:

* UI/presentation
* Components
* Business logic
* Services
* API clients
* Data access
* State management
* Utilities
* Configuration
* Types/interfaces
* Validation
* Authentication
* External integrations

Avoid putting unrelated responsibilities into the same file.

Large files should be split when doing so improves maintainability.

However, do not create dozens of tiny files without a meaningful reason.

Use sensible module boundaries.

## 5. Eliminate Duplication

Search the codebase for repeated logic.

If multiple parts of the project perform the same operation, consider extracting the shared functionality into an appropriate reusable module.

Avoid unnecessary duplication of:

* API calls
* Validation
* Error handling
* Formatting
* UI logic
* Configuration
* Business rules
* Utility functions

Before creating a new function or component, check whether an existing implementation can be reused or improved.

## 6. Improve Naming and Consistency

Use clear and descriptive names for:

* Files
* Directories
* Functions
* Variables
* Classes
* Components
* Hooks
* Services
* Types
* Constants

Follow the project's existing conventions when they are reasonable.

If the project has inconsistent conventions, establish a clear convention and gradually standardize the relevant code.

## 7. Remove Technical Debt

Clean up unnecessary complexity.

Remove or improve:

* Dead code.
* Unused imports.
* Unused variables.
* Obsolete functions.
* Duplicate implementations.
* Temporary hacks.
* Redundant wrappers.
* Unnecessary dependencies.
* Commented-out old code.
* Unreachable code.

Do not remove code simply because it appears unused without verifying that it is genuinely unnecessary.

## 8. Improve Large and Complex Functions

When a function has too many responsibilities, break it into smaller logical functions.

Prefer:

```text
One function → one clear responsibility
```

over:

```text
One function → validation + API call + transformation + state update + UI logic + error handling
```

Extract meaningful units of logic while keeping the overall flow easy to understand.

Do not over-engineer simple functionality.

## 9. Improve Component Architecture

For frontend projects:

* Identify oversized components.
* Separate reusable UI components.
* Extract business logic from presentation components.
* Extract reusable hooks when appropriate.
* Avoid unnecessary prop drilling.
* Avoid duplicated UI logic.
* Keep components focused on a clear responsibility.

Do not split components simply because they are long. Split them when they represent distinct responsibilities or reusable concepts.

## 10. Improve Dependency Structure

Maintain a clean dependency direction.

Avoid unnecessary circular dependencies.

Prefer architectures where:

```text
UI → Application Logic → Services → Infrastructure
```

rather than allowing every part of the application to directly depend on everything else.

Shared modules should remain genuinely shared and should not become dumping grounds for unrelated functionality.

## 11. Refactor Incrementally

For large projects, do not blindly rewrite the entire codebase.

Perform the refactor in logical stages.

After each major stage:

1. Verify the modified code.
2. Check imports and references.
3. Check for broken dependencies.
4. Run available tests/build/lint/type checks.
5. Fix any problems.
6. Continue with the next stage.

Avoid leaving the project in a partially broken state.

## 12. Validate Everything

After refactoring, perform a complete technical review.

Check for:

* Syntax errors.
* Type errors.
* Broken imports.
* Missing exports.
* Incorrect paths.
* Circular dependencies.
* Duplicate implementations.
* Undefined references.
* Broken API calls.
* Incorrect state flow.
* Runtime issues.
* Build failures.
* Test failures.
* Lint errors.
* Unexpected behavior.

If tests, linting, type checking, or builds are available, run them.

If something fails because of the refactor, fix it before considering the refactor complete.

## 13. Do Not Blindly Rewrite

Never rewrite large parts of the project simply because they could be written differently.

Do not:

* Replace working architecture without reason.
* Introduce unnecessary frameworks.
* Add unnecessary dependencies.
* Create abstractions that are not needed.
* Rename everything unnecessarily.
* Move files without architectural justification.
* Rewrite entire files when only a small structural change is required.

Every significant change should have a reason.

## 14. Think About Future Development

A successful refactor should make future development easier.

After refactoring, a developer should be able to answer:

* Where does this feature belong?
* Where should I add a new API integration?
* Where should business logic live?
* Where should shared functionality go?
* Where is application state managed?
* Where are external services configured?
* Which component owns this responsibility?

The architecture should make these decisions obvious.

## 15. Refactoring Quality Standard

Before finishing, ask yourself:

> "If another senior developer joined this project tomorrow, would this structure make the project easier to understand?"

If the answer is no, continue improving the structure.

The final codebase should be:

* Clean
* Modular
* Maintainable
* Scalable
* Consistent
* Understandable
* Testable
* Efficient
* Logically organized
* Free from unnecessary duplication

## Final Rule

Do not treat refactoring as simply "cleaning up code."

Treat it as **architectural improvement**.

First understand the system, then identify structural problems, design a better architecture, implement the changes carefully, and finally verify that the entire project still works correctly.

**Analyze → Plan → Refactor → Validate → Fix → Re-check.**
