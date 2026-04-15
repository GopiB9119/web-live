const assert = require('node:assert/strict');

const { inferNormalizedFieldId, rankFieldMatches } = require('../src/executor/field-discovery');
const { buildAnswerForField } = require('../src/planner/answer-from-resume');

const hispanicEthnicityField = {
  formIndex: 0,
  selector: '#hispanic_ethnicity',
  tagName: 'input',
  type: 'text',
  name: '',
  id: 'hispanic_ethnicity',
  labelText: 'Are you Hispanic/Latino? Are you Hispanic/Latino?',
  legendText: '',
  describedByText: '',
  placeholder: '',
  ariaLabel: '',
  autocomplete: '',
  title: '',
  inputValue: '',
  required: false,
  disabled: false,
  visible: true,
  hasValue: false,
  hasSelectedFile: false,
  valuePreview: ''
};

const cityField = {
  formIndex: 0,
  selector: '#city',
  tagName: 'input',
  type: 'text',
  name: '',
  id: 'city',
  labelText: 'City*',
  legendText: '',
  describedByText: '',
  placeholder: '',
  ariaLabel: '',
  autocomplete: 'address-level2',
  title: '',
  inputValue: '',
  required: true,
  disabled: false,
  visible: true,
  hasValue: false,
  hasSelectedFile: false,
  valuePreview: ''
};

const normalizedHispanicEthnicityField = {
  ...hispanicEthnicityField,
  candidateText: [
    hispanicEthnicityField.labelText,
    hispanicEthnicityField.id,
    hispanicEthnicityField.type
  ].join(' '),
  normalizedFieldId: inferNormalizedFieldId(hispanicEthnicityField)
};

const normalizedCityField = {
  ...cityField,
  candidateText: [cityField.labelText, cityField.id, cityField.autocomplete, cityField.type].join(' '),
  normalizedFieldId: inferNormalizedFieldId(cityField)
};

assert.notEqual(
  normalizedHispanicEthnicityField.normalizedFieldId,
  'city',
  'ethnicity fields must not normalize to city'
);

const ranked = rankFieldMatches(
  {
    primaryForm: { index: 0 },
    fields: [normalizedHispanicEthnicityField, normalizedCityField]
  },
  {
    actionType: 'fill_field',
    payload: {
      fieldId: 'city',
      label: 'city',
      value: 'Hyderabad'
    }
  },
  { limit: 2 }
);

assert.equal(ranked.topCandidates[0]?.selector, '#city', 'city action should prefer the actual city input');
assert.equal(ranked.topCandidates[0]?.normalizedFieldId, 'city');
assert.equal(
  ranked.topCandidates.some(
    (candidate) => candidate.selector === '#hispanic_ethnicity' && candidate.matchedSignals.some((signal) => signal.includes('city'))
  ),
  false,
  'ethnicity fields must not report city semantic matches'
);

const schoolField = {
  formIndex: 0,
  selector: '#school--0',
  tagName: 'input',
  type: 'text',
  name: '',
  id: 'school--0',
  labelText: 'School* School*',
  legendText: '',
  describedByText: 'Select...',
  placeholder: '',
  ariaLabel: '',
  autocomplete: 'off',
  title: '',
  inputValue: '',
  required: true,
  disabled: false,
  visible: true,
  hasValue: false,
  hasSelectedFile: false,
  valuePreview: ''
};

const normalizedSchoolField = {
  ...schoolField,
  candidateText: [schoolField.labelText, schoolField.id, schoolField.describedByText, schoolField.type].join(' '),
  normalizedFieldId: inferNormalizedFieldId(schoolField)
};

assert.equal(normalizedSchoolField.normalizedFieldId, 'education_institution', 'school fields must normalize to education institution');

const educationAnswer = buildAnswerForField(
  {
    fieldId: 'education_institution',
    label: 'school',
    type: 'text',
    required: true
  },
  {
    profile: {
      full_name: 'Vamsi Banoth',
      location: 'Hyderabad, Telangana, India'
    },
    raw_profile_json: {
      source_provenance: {
        profile: {}
      }
    },
    education: [
      {
        institution: 'Malla Reddy Institute of Engineering and Technology',
        degree: 'B.Tech in Information Technology (IT)',
        source_json: {
          institution: 'resume:education.institution'
        }
      }
    ]
  },
  {
    title: 'Backend Engineer II',
    company_name: 'AppLovin'
  }
);

assert.equal(educationAnswer.supported, true, 'education institution should be answerable from the profile');
assert.equal(educationAnswer.value, 'Malla Reddy Institute of Engineering and Technology');

console.log('check-field-discovery: ok');