-- Migration 0003: default categories, seeded from misc/categories.json plus
-- an Income group (not present in that file, but required so deposits have
-- somewhere to go). user_id NULL = visible to every user. name_key drives
-- translation (src/web/lib/i18n); name is the English fallback.

-- Income (kind = income)
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-income', NULL, NULL, 'income', 'Income', 'cat-income'),
  ('cat-income-salary', NULL, 'cat-income', 'income', 'Salary', 'cat-income-salary'),
  ('cat-income-freelance', NULL, 'cat-income', 'income', 'Freelance', 'cat-income-freelance'),
  ('cat-income-gifts', NULL, 'cat-income', 'income', 'Gifts Received', 'cat-income-gifts'),
  ('cat-income-refund', NULL, 'cat-income', 'income', 'Refund', 'cat-income-refund'),
  ('cat-income-other', NULL, 'cat-income', 'income', 'Other Income', 'cat-income-other');

-- Housing
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-housing', NULL, NULL, 'expense', 'Housing', 'cat-housing'),
  ('cat-housing-rent', NULL, 'cat-housing', 'expense', 'Rent', 'cat-housing-rent'),
  ('cat-housing-mortgage', NULL, 'cat-housing', 'expense', 'Mortgage', 'cat-housing-mortgage'),
  ('cat-housing-property-taxes', NULL, 'cat-housing', 'expense', 'Property Taxes', 'cat-housing-property-taxes'),
  ('cat-housing-repairs', NULL, 'cat-housing', 'expense', 'Home Repairs & Maintenance', 'cat-housing-repairs'),
  ('cat-housing-hoa', NULL, 'cat-housing', 'expense', 'HOA Fees', 'cat-housing-hoa');

-- Utilities
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-utilities', NULL, NULL, 'expense', 'Utilities', 'cat-utilities'),
  ('cat-utilities-electricity', NULL, 'cat-utilities', 'expense', 'Electricity', 'cat-utilities-electricity'),
  ('cat-utilities-gas', NULL, 'cat-utilities', 'expense', 'Gas', 'cat-utilities-gas'),
  ('cat-utilities-water', NULL, 'cat-utilities', 'expense', 'Water', 'cat-utilities-water'),
  ('cat-utilities-internet', NULL, 'cat-utilities', 'expense', 'Internet', 'cat-utilities-internet'),
  ('cat-utilities-phone', NULL, 'cat-utilities', 'expense', 'Phone', 'cat-utilities-phone'),
  ('cat-utilities-trash', NULL, 'cat-utilities', 'expense', 'Trash', 'cat-utilities-trash');

-- Food
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-food', NULL, NULL, 'expense', 'Food', 'cat-food'),
  ('cat-food-groceries', NULL, 'cat-food', 'expense', 'Groceries', 'cat-food-groceries'),
  ('cat-food-restaurants', NULL, 'cat-food', 'expense', 'Restaurants', 'cat-food-restaurants'),
  ('cat-food-takeout', NULL, 'cat-food', 'expense', 'Takeout & Delivery', 'cat-food-takeout'),
  ('cat-food-coffee', NULL, 'cat-food', 'expense', 'Coffee & Snacks', 'cat-food-coffee'),
  ('cat-food-drinks', NULL, 'cat-food', 'expense', 'Drinks', 'cat-food-drinks');

-- Transportation
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-transportation', NULL, NULL, 'expense', 'Transportation', 'cat-transportation'),
  ('cat-transportation-car-payment', NULL, 'cat-transportation', 'expense', 'Car Payment', 'cat-transportation-car-payment'),
  ('cat-transportation-fuel', NULL, 'cat-transportation', 'expense', 'Fuel', 'cat-transportation-fuel'),
  ('cat-transportation-public-transit', NULL, 'cat-transportation', 'expense', 'Public Transit', 'cat-transportation-public-transit'),
  ('cat-transportation-rideshare', NULL, 'cat-transportation', 'expense', 'Rideshare & Taxi', 'cat-transportation-rideshare'),
  ('cat-transportation-parking', NULL, 'cat-transportation', 'expense', 'Parking', 'cat-transportation-parking'),
  ('cat-transportation-maintenance', NULL, 'cat-transportation', 'expense', 'Vehicle Maintenance', 'cat-transportation-maintenance'),
  ('cat-transportation-service', NULL, 'cat-transportation', 'expense', 'Vehicle Service', 'cat-transportation-service'),
  ('cat-transportation-tolls', NULL, 'cat-transportation', 'expense', 'Tolls', 'cat-transportation-tolls');

-- Insurance (as defined in misc/categories.json, including "Salary" as given)
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-insurance', NULL, NULL, 'expense', 'Insurance', 'cat-insurance'),
  ('cat-insurance-health', NULL, 'cat-insurance', 'expense', 'Health', 'cat-insurance-health'),
  ('cat-insurance-auto', NULL, 'cat-insurance', 'expense', 'Auto', 'cat-insurance-auto'),
  ('cat-insurance-home', NULL, 'cat-insurance', 'expense', 'Home & Renters', 'cat-insurance-home'),
  ('cat-insurance-life', NULL, 'cat-insurance', 'expense', 'Life', 'cat-insurance-life'),
  ('cat-insurance-disability', NULL, 'cat-insurance', 'expense', 'Disability', 'cat-insurance-disability'),
  ('cat-insurance-salary', NULL, 'cat-insurance', 'expense', 'Salary', 'cat-insurance-salary');

-- Healthcare
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-healthcare', NULL, NULL, 'expense', 'Healthcare', 'cat-healthcare'),
  ('cat-healthcare-doctor', NULL, 'cat-healthcare', 'expense', 'Doctor Visits', 'cat-healthcare-doctor'),
  ('cat-healthcare-prescriptions', NULL, 'cat-healthcare', 'expense', 'Prescriptions', 'cat-healthcare-prescriptions'),
  ('cat-healthcare-dental', NULL, 'cat-healthcare', 'expense', 'Dental', 'cat-healthcare-dental'),
  ('cat-healthcare-vision', NULL, 'cat-healthcare', 'expense', 'Vision', 'cat-healthcare-vision'),
  ('cat-healthcare-therapy', NULL, 'cat-healthcare', 'expense', 'Therapy & Mental Health', 'cat-healthcare-therapy');

-- Debt & Loans
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-debt', NULL, NULL, 'expense', 'Debt & Loans', 'cat-debt'),
  ('cat-debt-credit-card', NULL, 'cat-debt', 'expense', 'Credit Card Payments', 'cat-debt-credit-card'),
  ('cat-debt-student-loans', NULL, 'cat-debt', 'expense', 'Student Loans', 'cat-debt-student-loans'),
  ('cat-debt-personal-loans', NULL, 'cat-debt', 'expense', 'Personal Loans', 'cat-debt-personal-loans');

-- Savings & Investments
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-savings', NULL, NULL, 'expense', 'Savings & Investments', 'cat-savings'),
  ('cat-savings-retirement', NULL, 'cat-savings', 'expense', 'Retirement Contributions', 'cat-savings-retirement'),
  ('cat-savings-emergency', NULL, 'cat-savings', 'expense', 'Emergency Fund', 'cat-savings-emergency'),
  ('cat-savings-brokerage', NULL, 'cat-savings', 'expense', 'Brokerage', 'cat-savings-brokerage');

-- Personal & Family
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-personal', NULL, NULL, 'expense', 'Personal & Family', 'cat-personal'),
  ('cat-personal-clothing', NULL, 'cat-personal', 'expense', 'Clothing', 'cat-personal-clothing'),
  ('cat-personal-grooming', NULL, 'cat-personal', 'expense', 'Haircuts & Grooming', 'cat-personal-grooming'),
  ('cat-personal-toiletries', NULL, 'cat-personal', 'expense', 'Toiletries', 'cat-personal-toiletries'),
  ('cat-personal-childcare', NULL, 'cat-personal', 'expense', 'Childcare', 'cat-personal-childcare'),
  ('cat-personal-pet-care', NULL, 'cat-personal', 'expense', 'Pet Care', 'cat-personal-pet-care'),
  ('cat-personal-education', NULL, 'cat-personal', 'expense', 'Education & Tuition', 'cat-personal-education');

-- Entertainment & Leisure
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-entertainment', NULL, NULL, 'expense', 'Entertainment & Leisure', 'cat-entertainment'),
  ('cat-entertainment-streaming', NULL, 'cat-entertainment', 'expense', 'Streaming Services', 'cat-entertainment-streaming'),
  ('cat-entertainment-hobbies', NULL, 'cat-entertainment', 'expense', 'Hobbies', 'cat-entertainment-hobbies'),
  ('cat-entertainment-events', NULL, 'cat-entertainment', 'expense', 'Events', 'cat-entertainment-events'),
  ('cat-entertainment-subscriptions', NULL, 'cat-entertainment', 'expense', 'Subscriptions', 'cat-entertainment-subscriptions'),
  ('cat-entertainment-books', NULL, 'cat-entertainment', 'expense', 'Books', 'cat-entertainment-books'),
  ('cat-entertainment-games', NULL, 'cat-entertainment', 'expense', 'Games', 'cat-entertainment-games');

-- Travel
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-travel', NULL, NULL, 'expense', 'Travel', 'cat-travel'),
  ('cat-travel-flights', NULL, 'cat-travel', 'expense', 'Flights', 'cat-travel-flights'),
  ('cat-travel-hotels', NULL, 'cat-travel', 'expense', 'Hotels', 'cat-travel-hotels'),
  ('cat-travel-vacation', NULL, 'cat-travel', 'expense', 'Vacation Spending', 'cat-travel-vacation');

-- Shopping
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-shopping', NULL, NULL, 'expense', 'Shopping', 'cat-shopping'),
  ('cat-shopping-household', NULL, 'cat-shopping', 'expense', 'Household Goods', 'cat-shopping-household'),
  ('cat-shopping-electronics', NULL, 'cat-shopping', 'expense', 'Electronics', 'cat-shopping-electronics'),
  ('cat-shopping-furniture', NULL, 'cat-shopping', 'expense', 'Furniture', 'cat-shopping-furniture'),
  ('cat-shopping-general', NULL, 'cat-shopping', 'expense', 'General Purchases', 'cat-shopping-general');

-- Gifts & Donations
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-gifts', NULL, NULL, 'expense', 'Gifts & Donations', 'cat-gifts'),
  ('cat-gifts-gifts', NULL, 'cat-gifts', 'expense', 'Gifts', 'cat-gifts-gifts'),
  ('cat-gifts-charity', NULL, 'cat-gifts', 'expense', 'Charitable Giving', 'cat-gifts-charity');

-- Fees & Taxes
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-fees', NULL, NULL, 'expense', 'Fees & Taxes', 'cat-fees'),
  ('cat-fees-bank', NULL, 'cat-fees', 'expense', 'Bank Fees', 'cat-fees-bank'),
  ('cat-fees-income-taxes', NULL, 'cat-fees', 'expense', 'Income Taxes', 'cat-fees-income-taxes'),
  ('cat-fees-legal', NULL, 'cat-fees', 'expense', 'Professional & Legal Fees', 'cat-fees-legal');

-- Business & Work
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-business', NULL, NULL, 'expense', 'Business & Work', 'cat-business'),
  ('cat-business-supplies', NULL, 'cat-business', 'expense', 'Work Supplies', 'cat-business-supplies'),
  ('cat-business-development', NULL, 'cat-business', 'expense', 'Professional Development', 'cat-business-development'),
  ('cat-business-memberships', NULL, 'cat-business', 'expense', 'Memberships', 'cat-business-memberships');

-- Miscellaneous
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-misc', NULL, NULL, 'expense', 'Miscellaneous', 'cat-misc'),
  ('cat-misc-other', NULL, 'cat-misc', 'expense', 'Other', 'cat-misc-other');
