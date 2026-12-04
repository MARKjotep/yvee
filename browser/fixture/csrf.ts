import { requestJSON } from '../../src/yvee/platform/request';

Object.assign(window, { csrfRequest: requestJSON });
