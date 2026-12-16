# Design package checks

00-live-wire.json: PASS outer JSON schema, unique IDs, binding references, endpoint port types, acyclic graph (3 nodes, 2 edges).

01-controlled-amnesia.json: PASS outer JSON schema, unique IDs, binding references, endpoint port types, acyclic graph (9 nodes, 10 edges).

02-human-interlock.json: PASS outer JSON schema, unique IDs, binding references, endpoint port types, acyclic graph (5 nodes, 4 edges).

03-copium-detector.json: PASS outer JSON schema, unique IDs, binding references, endpoint port types, acyclic graph (9 nodes, 11 edges).

These are static checks of design fixtures, not runtime validation or application tests. Registry configuration schemas, required port checks and execution behavior remain implementation work.

This is historical design-package evidence. Current runtime validation and registered component coverage are documented in [Feature matrix](FEATURE_MATRIX.md). Future examples remain inert design fixtures.
