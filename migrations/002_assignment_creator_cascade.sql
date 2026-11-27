-- Deleting an instructor must also delete the assignments they created (they already cascade via classes);
-- without a delete rule, removing an instructor with assignments failed with a foreign-key violation.
ALTER TABLE assignments DROP CONSTRAINT assignments_created_by_fkey;
ALTER TABLE assignments ADD CONSTRAINT assignments_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;
